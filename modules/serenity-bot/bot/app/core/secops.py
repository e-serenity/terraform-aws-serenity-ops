"""Serenity-SecOps Sub-Agent: Autonomous CVE verification and dedicated DynamoDB tracking.

Handles:
- External read-only CVE verification via OSV.dev (free, no API key required, toggleable for air-gapped VPCs).
- Scoped `sts:AssumeRole` delegation onto `serenity-agent-secops` for autonomous DynamoDB read/write.
- Daily vulnerability history snapshots (`PK = HISTORY`, `SK = DATE#YYYY-MM-DD`) tracking total, new, and closed CVEs.
"""

from datetime import datetime, timezone
import json
import logging
import os
import re
from typing import Any, Literal
import urllib.error
import urllib.request

from boto3.dynamodb.conditions import Key
from langchain_core.tools import tool
from pydantic import BaseModel, Field, field_validator

from app.config import settings
from app.core import hub
from app.core.utils.redaction import redact_secrets

logger = logging.getLogger("serenity-ops.secops")

AWS_REGION = os.environ.get("AWS_REGION", os.environ.get("AWS_DEFAULT_REGION", "eu-west-3"))

CVE_ID_PATTERN = re.compile(r"^CVE-\d{4}-\d{4,7}$", re.IGNORECASE)
GHSA_ID_PATTERN = re.compile(r"^GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$", re.IGNORECASE)
URL_PATTERN = re.compile(r"^https?://[^\s<>\"']+$", re.IGNORECASE)

VALID_SEVERITIES = ("CRITICAL", "HIGH", "MEDIUM", "LOW")
VALID_STATUSES = ("OPEN", "IN_PROGRESS", "MITIGATED", "NOT_APPLICABLE", "CLOSED")
VALID_SERVICE_TYPES = ("app", "infra", "platform", "other")
ACTIVE_STATUSES = {"OPEN", "IN_PROGRESS", "MITIGATED"}

OSV_API_BASE = "https://api.osv.dev/v1/vulns"
OSV_TIMEOUT_SECONDS = 5


class CVEVulnerabilityRecord(BaseModel):
    """Strictly validated CVE record written to the dedicated Serenity-SecOps DynamoDB table."""

    cve_id: str = Field(..., description="Standard CVE identifier (e.g. CVE-2026-12345).")
    service: str = Field(..., min_length=1, max_length=120, description="Target service or infrastructure component.")
    service_type: Literal["app", "infra", "platform", "other"] = Field(
        default="app",
        description="Component category: 'app', 'infra', 'platform', or 'other'.",
    )
    severity: Literal["CRITICAL", "HIGH", "MEDIUM", "LOW"] = Field(
        default="MEDIUM",
        description="Assessed CVE criticality.",
    )
    status: Literal["OPEN", "IN_PROGRESS", "MITIGATED", "NOT_APPLICABLE", "CLOSED"] = Field(
        default="OPEN",
        description="Operational lifecycle status.",
    )
    feasible: bool = Field(
        default=True,
        description="Whether remediation/patching is currently feasible (true) or blocked/no upstream fix (false).",
    )
    feasibility_reason: str = Field(
        default="",
        max_length=500,
        description="Concise rationale explaining why patching is feasible or blocked.",
    )
    package_name: str = Field(default="", max_length=200)
    installed_version: str = Field(default="", max_length=100)
    fixed_version: str = Field(default="", max_length=100)
    ticket_urls: list[str] = Field(default_factory=list)
    source: str = Field(default="slack", max_length=80)
    verification_summary: str = Field(default="", max_length=1500)
    negative_findings: list[str] = Field(default_factory=list)

    @field_validator("cve_id", mode="before")
    @classmethod
    def _validate_cve_id(cls, val: object) -> str:
        cleaned = str(val or "").strip().upper()
        if not (CVE_ID_PATTERN.match(cleaned) or GHSA_ID_PATTERN.match(cleaned)):
            raise ValueError(f"Invalid vulnerability identifier '{cleaned}'. Expected CVE-YYYY-NNNNN or GHSA-xxxx-xxxx-xxxx.")
        return cleaned

    @field_validator("severity", mode="before")
    @classmethod
    def _normalize_severity(cls, val: object) -> str:
        cleaned = str(val or "MEDIUM").strip().upper()
        if cleaned in ("WARN", "WARNING", "MODERATE"):
            return "MEDIUM"
        if cleaned in ("INFO", "INFORMATIONAL", "NONE"):
            return "LOW"
        if cleaned not in VALID_SEVERITIES:
            return "MEDIUM"
        return cleaned

    @field_validator("status", mode="before")
    @classmethod
    def _normalize_status(cls, val: object) -> str:
        cleaned = str(val or "OPEN").strip().upper().replace(" ", "_").replace("-", "_")
        aliases = {
            "NEW": "OPEN",
            "DETECTED": "OPEN",
            "RESOLVED": "CLOSED",
            "FIXED": "CLOSED",
            "FALSE_POSITIVE": "NOT_APPLICABLE",
            "NA": "NOT_APPLICABLE",
            "N/A": "NOT_APPLICABLE",
            "WONT_FIX": "MITIGATED",
        }
        cleaned = aliases.get(cleaned, cleaned)
        if cleaned not in VALID_STATUSES:
            return "OPEN"
        return cleaned

    @field_validator("service_type", mode="before")
    @classmethod
    def _normalize_service_type(cls, val: object) -> str:
        cleaned = str(val or "app").strip().lower()
        if cleaned not in VALID_SERVICE_TYPES:
            return "app"
        return cleaned

    @field_validator("service", "feasibility_reason", "package_name", "installed_version", "fixed_version", "source", "verification_summary", mode="before")
    @classmethod
    def _redact_strings(cls, val: object) -> str:
        if val is None:
            return ""
        return redact_secrets(str(val).strip())

    @field_validator("ticket_urls", mode="before")
    @classmethod
    def _validate_ticket_urls(cls, val: object) -> list[str]:
        if not val:
            return []
        raw_items = [val] if isinstance(val, str) else list(val) if isinstance(val, (list, tuple, set)) else []
        cleaned: list[str] = []
        seen: set[str] = set()
        for item in raw_items:
            url = str(item or "").strip().strip("<>")
            if url and URL_PATTERN.match(url) and url not in seen:
                seen.add(url)
                cleaned.append(url)
        return cleaned[:10]

    @field_validator("negative_findings", mode="before")
    @classmethod
    def _clean_negative_findings(cls, val: object) -> list[str]:
        if not val:
            return []
        raw_items = [val] if isinstance(val, str) else list(val) if isinstance(val, (list, tuple)) else []
        return [redact_secrets(str(x).strip()) for x in raw_items if str(x).strip()][:10]


def slugify_service(service: str) -> str:
    """Converts a service display name into a deterministic DynamoDB partition key suffix."""
    slug = re.sub(r"[^a-z0-9]+", "-", (service or "unknown").strip().lower()).strip("-")
    return slug or "unknown"


def _infer_severity_from_cvss(score_str: str) -> str | None:
    """Maps a numeric CVSS score or vector string hint to CRITICAL/HIGH/MEDIUM/LOW."""
    if not score_str:
        return None
    try:
        numeric = float(score_str)
        if numeric >= 9.0:
            return "CRITICAL"
        if numeric >= 7.0:
            return "HIGH"
        if numeric >= 4.0:
            return "MEDIUM"
        return "LOW"
    except ValueError:
        return None


def lookup_cve_osv(cve_id: str) -> dict[str, Any]:
    """Queries the public read-only OSV.dev API to verify CVE metadata and fixed versions.

    Returns a structured dict and never raises on network or HTTP errors so air-gapped
    environments degrade cleanly with explicit negative findings.
    """
    normalized = (cve_id or "").strip().upper()
    if not (CVE_ID_PATTERN.match(normalized) or GHSA_ID_PATTERN.match(normalized)):
        return {
            "found": False,
            "cve_id": normalized,
            "error": "Invalid CVE or GHSA identifier format.",
        }

    if not settings.secops_enable_osv_lookup:
        return {
            "found": False,
            "enabled": False,
            "cve_id": normalized,
            "note": "External OSV.dev lookup is disabled (SECOPS_ENABLE_OSV_LOOKUP=false). Verify using internal context and Slack payload.",
        }

    url = f"{OSV_API_BASE}/{normalized}"
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "serenity-ops-secops/0.1.5",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=OSV_TIMEOUT_SECONDS) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return {
                "found": False,
                "enabled": True,
                "cve_id": normalized,
                "error": f"Vulnerability '{normalized}' not found in OSV.dev database (HTTP 404).",
            }
        return {
            "found": False,
            "enabled": True,
            "cve_id": normalized,
            "error": f"OSV.dev API returned HTTP {exc.code}.",
        }
    except Exception as exc:
        return {
            "found": False,
            "enabled": True,
            "cve_id": normalized,
            "error": f"OSV.dev lookup unavailable ({type(exc).__name__}: {exc}).",
        }

    affected_packages: list[dict[str, Any]] = []
    all_fixed_versions: list[str] = []
    for entry in payload.get("affected") or []:
        pkg = entry.get("package") or {}
        fixed_versions: list[str] = []
        introduced_versions: list[str] = []
        for rng in entry.get("ranges") or []:
            for ev in rng.get("events") or []:
                if fixed := ev.get("fixed"):
                    fixed_versions.append(str(fixed))
                    if str(fixed) not in all_fixed_versions:
                        all_fixed_versions.append(str(fixed))
                if intro := ev.get("introduced"):
                    introduced_versions.append(str(intro))
        affected_packages.append(
            {
                "ecosystem": pkg.get("ecosystem", ""),
                "name": pkg.get("name", ""),
                "introduced": introduced_versions[:5],
                "fixed": fixed_versions[:5],
            }
        )

    db_specific = payload.get("database_specific") or {}
    severity_entries = payload.get("severity") or []
    cvss_vectors = [
        f"{s.get('type', 'CVSS')}: {s.get('score', '')}"
        for s in severity_entries
        if isinstance(s, dict) and s.get("score")
    ]
    severity_hint = str(db_specific.get("severity") or "").upper()
    if severity_hint not in VALID_SEVERITIES:
        severity_hint = ""
        for s in severity_entries:
            inferred = _infer_severity_from_cvss(str(s.get("score") or ""))
            if inferred:
                severity_hint = inferred
                break

    references = [
        str(ref.get("url"))
        for ref in (payload.get("references") or [])
        if isinstance(ref, dict) and ref.get("url")
    ][:6]

    return {
        "found": True,
        "enabled": True,
        "cve_id": payload.get("id", normalized),
        "aliases": (payload.get("aliases") or [])[:5],
        "summary": str(payload.get("summary") or "")[:400],
        "details": str(payload.get("details") or "")[:900],
        "withdrawn": bool(payload.get("withdrawn")),
        "severity_hint": severity_hint or "UNKNOWN",
        "cvss": cvss_vectors[:3],
        "has_fix": len(all_fixed_versions) > 0,
        "fixed_versions": all_fixed_versions[:8],
        "affected_packages": affected_packages[:8],
        "references": references,
    }


def _recompute_daily_history(
    table,
    *,
    is_new_cve: bool,
    transitioned_to_closed: bool,
    now_iso: str,
) -> dict[str, Any]:
    """Updates today's daily snapshot (PK='HISTORY', SK='DATE#YYYY-MM-DD') with exact active totals."""
    today = now_iso[:10]
    history_pk = "HISTORY"
    history_sk = f"DATE#{today}"

    # Count currently active CVEs across all services so `total` stays drift-free.
    active_total = 0
    scan_kwargs: dict[str, Any] = {
        "ProjectionExpression": "PK, #st",
        "ExpressionAttributeNames": {"#st": "status"},
    }
    while True:
        resp = table.scan(**scan_kwargs)
        for item in resp.get("Items") or []:
            if str(item.get("PK", "")).startswith("SERVICE#"):
                if str(item.get("status", "OPEN")).upper() in ACTIVE_STATUSES:
                    active_total += 1
        last_key = resp.get("LastEvaluatedKey")
        if not last_key:
            break
        scan_kwargs["ExclusiveStartKey"] = last_key

    existing_hist = table.get_item(Key={"PK": history_pk, "SK": history_sk}).get("Item") or {}
    new_count = int(existing_hist.get("new", 0)) + (1 if is_new_cve else 0)
    closed_count = int(existing_hist.get("closed", 0)) + (1 if transitioned_to_closed else 0)

    snapshot = {
        "PK": history_pk,
        "SK": history_sk,
        "date": today,
        "total": active_total,
        "new": new_count,
        "closed": closed_count,
        "updated_at": now_iso,
    }
    table.put_item(Item=snapshot)
    return snapshot


def create_secops_tools(
    agent_role_arn: str,
    cve_table_name: str,
    assume_role_fn,
) -> list[Any]:
    """Creates scoped autonomous CVE verification and DynamoDB tracking tools for serenity-agent-secops."""

    def _get_cve_table():
        session = assume_role_fn(agent_role_arn, "serenity-agent-secops")
        return session.resource("dynamodb", region_name=AWS_REGION).Table(cve_table_name)

    @tool
    def secops_verify_cve_osv(cve_id: str) -> str:
        """Verify a CVE or GHSA identifier against the public read-only OSV.dev vulnerability database.

        Returns official summary, CVSS severity hint, withdrawn status, affected packages, and available fixed versions.
        Use this to verify whether a CVE is real and whether an upstream fix exists (`feasible`).
        Args:
            cve_id: Vulnerability identifier such as 'CVE-2026-12345' or 'GHSA-xxxx-xxxx-xxxx'.
        """
        result = lookup_cve_osv(cve_id)
        return json.dumps(result, ensure_ascii=False, indent=2)

    @tool
    def secops_get_cve(cve_id: str, service: str = "") -> str:
        """Look up an existing CVE record in the dedicated Serenity-SecOps DynamoDB table.

        Args:
            cve_id: Standard CVE identifier (e.g. 'CVE-2026-12345').
            service: Optional service name. When omitted, queries across all services using `cve-id-index`.
        """
        normalized_cve = (cve_id or "").strip().upper()
        table = _get_cve_table()
        if service and service.strip():
            pk = f"SERVICE#{slugify_service(service)}"
            sk = f"CVE#{normalized_cve}"
            item = table.get_item(Key={"PK": pk, "SK": sk}).get("Item")
            if not item:
                return json.dumps({"found": False, "cve_id": normalized_cve, "service": service})
            return json.dumps({"found": True, "record": item}, default=str, ensure_ascii=False, indent=2)

        resp = table.query(
            IndexName="cve-id-index",
            KeyConditionExpression=Key("cve_id").eq(normalized_cve),
        )
        items = resp.get("Items") or []
        return json.dumps(
            {"found": len(items) > 0, "count": len(items), "records": items},
            default=str,
            ensure_ascii=False,
            indent=2,
        )

    @tool
    def secops_list_service_cves(service: str = "", status: str = "") -> str:
        """List tracked CVEs from the dedicated Serenity-SecOps DynamoDB table, optionally filtered by service or status.

        Args:
            service: Optional service name (e.g. 'order-api' or 'Infra ECS Prod').
            status: Optional status filter ('OPEN', 'IN_PROGRESS', 'MITIGATED', 'NOT_APPLICABLE', 'CLOSED').
        """
        table = _get_cve_table()
        items: list[dict[str, Any]] = []

        if service and service.strip():
            pk = f"SERVICE#{slugify_service(service)}"
            resp = table.query(KeyConditionExpression=Key("PK").eq(pk))
            items = resp.get("Items") or []
            if status and status.strip():
                target_status = status.strip().upper()
                items = [i for i in items if str(i.get("status", "")).upper() == target_status]
        elif status and status.strip():
            target_status = status.strip().upper()
            resp = table.query(
                IndexName="status-index",
                KeyConditionExpression=Key("status").eq(target_status),
                ScanIndexForward=False,
                Limit=100,
            )
            items = resp.get("Items") or []
        else:
            resp = table.scan(Limit=100)
            items = [i for i in (resp.get("Items") or []) if str(i.get("PK", "")).startswith("SERVICE#")]

        return json.dumps(
            {"count": len(items), "records": items[:50]},
            default=str,
            ensure_ascii=False,
            indent=2,
        )

    @tool
    def secops_upsert_cve(
        cve_id: str,
        service: str,
        severity: str,
        status: str = "OPEN",
        feasible: bool = True,
        feasibility_reason: str = "",
        service_type: str = "app",
        package_name: str = "",
        installed_version: str = "",
        fixed_version: str = "",
        ticket_urls: list[str] | None = None,
        verification_summary: str = "",
        negative_findings: list[str] | None = None,
        source: str = "slack",
    ) -> str:
        """Autonomously create or update a verified CVE record in the dedicated Serenity-SecOps DynamoDB table.

        This tool executes autonomously via `sts:AssumeRole` on `serenity-agent-secops` (no HITL approval needed)
        and automatically updates the daily vulnerability history snapshot (`total`, `new`, `closed`).
        Args:
            cve_id: Standard CVE identifier (e.g. 'CVE-2026-12345').
            service: Target service or infrastructure name (e.g. 'App Checkout', 'Infra ECS Prod').
            severity: Criticality ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW').
            status: Lifecycle status ('OPEN', 'IN_PROGRESS', 'MITIGATED', 'NOT_APPLICABLE', 'CLOSED').
            feasible: True if patching/remediation is feasible now; False if no upstream fix exists or blocked.
            feasibility_reason: Short justification for feasibility classification.
            service_type: Category ('app', 'infra', 'platform', 'other').
            package_name: Vulnerable package or base image name if known.
            installed_version: Currently deployed version if known.
            fixed_version: Upstream patched version if available.
            ticket_urls: Optional list of tracking ticket URLs (Jira, GitLab, GitHub, Linear).
            verification_summary: Evidence-based summary of the CVE verification.
            negative_findings: Any verification gaps (e.g. repo inaccessible, OSV unavailable).
            source: Alert source (defaults to 'slack').
        """
        validated = CVEVulnerabilityRecord(
            cve_id=cve_id,
            service=service,
            service_type=service_type,
            severity=severity,
            status=status,
            feasible=feasible,
            feasibility_reason=feasibility_reason,
            package_name=package_name,
            installed_version=installed_version,
            fixed_version=fixed_version,
            ticket_urls=ticket_urls or [],
            verification_summary=verification_summary,
            negative_findings=negative_findings or [],
            source=source,
        )

        table = _get_cve_table()
        pk = f"SERVICE#{slugify_service(validated.service)}"
        sk = f"CVE#{validated.cve_id}"
        now_iso = datetime.now(timezone.utc).isoformat()

        existing = table.get_item(Key={"PK": pk, "SK": sk}).get("Item")
        is_new_cve = existing is None
        prev_status = str(existing.get("status", "")).upper() if existing else ""
        transitioned_to_closed = (not is_new_cve) and prev_status != "CLOSED" and validated.status == "CLOSED"

        merged_tickets = list(validated.ticket_urls)
        if existing:
            for existing_url in existing.get("ticket_urls") or []:
                if isinstance(existing_url, str) and existing_url not in merged_tickets:
                    merged_tickets.append(existing_url)

        first_seen = str(existing.get("first_seen") or now_iso) if existing else now_iso
        if validated.status == "CLOSED":
            closed_at = str(existing.get("closed_at") or now_iso) if existing else now_iso
        else:
            closed_at = ""

        item: dict[str, Any] = {
            "PK": pk,
            "SK": sk,
            "cve_id": validated.cve_id,
            "service": validated.service,
            "service_slug": slugify_service(validated.service),
            "service_type": validated.service_type,
            "severity": validated.severity,
            "status": validated.status,
            "feasible": validated.feasible,
            "feasibility_reason": validated.feasibility_reason,
            "package_name": validated.package_name,
            "installed_version": validated.installed_version,
            "fixed_version": validated.fixed_version,
            "ticket_urls": merged_tickets[:10],
            "source": validated.source,
            "verification_summary": validated.verification_summary,
            "negative_findings": validated.negative_findings,
            "first_seen": first_seen,
            "updated_at": now_iso,
            "closed_at": closed_at,
            "updated_by": "serenity-agent-secops",
        }

        table.put_item(Item=item)

        history_snapshot = _recompute_daily_history(
            table,
            is_new_cve=is_new_cve,
            transitioned_to_closed=transitioned_to_closed,
            now_iso=now_iso,
        )

        # Record autonomous SecOps action in Serenity-Ops Hub activity log (best-effort)
        action_verb = "created" if is_new_cve else "updated"
        hub.record_incident(
            trigger=f"CVE Triage: {validated.cve_id} ({validated.service})",
            rca=validated.verification_summary or f"{validated.cve_id} verified and {action_verb} for {validated.service}.",
            mcp_traces=[
                f"serenity-agent-secops: {action_verb} {pk}/{sk} in {cve_table_name}",
                f"status={validated.status} feasible={validated.feasible} severity={validated.severity}",
            ],
            proposed_action={
                "agent": "serenity-agent-secops",
                "action": "upsert_cve",
                "target": f"{validated.service}/{validated.cve_id}",
                "status": "COMPLETED",
                "details": (
                    f"Autonomously {action_verb} {validated.cve_id} on {validated.service} "
                    f"({validated.severity}, status={validated.status}, feasible={validated.feasible})."
                ),
            },
            severity=validated.severity,
            source="SecOps",
        )

        return json.dumps(
            {
                "operation": action_verb,
                "table": cve_table_name,
                "cve_id": validated.cve_id,
                "service": validated.service,
                "severity": validated.severity,
                "status": validated.status,
                "feasible": validated.feasible,
                "ticket_urls": merged_tickets[:10],
                "history_snapshot": history_snapshot,
            },
            default=str,
            ensure_ascii=False,
            indent=2,
        )

    return [secops_verify_cve_osv, secops_get_cve, secops_list_service_cves, secops_upsert_cve]
