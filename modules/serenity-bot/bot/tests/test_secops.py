import io
import json
from unittest.mock import MagicMock, patch

import pytest

from app.core import secops, subagents
from app.integrations.alert_detector import extract_cve_ids, parse_inbound_alert
from app.llm.orchestrator import generate_system_prompt


class _InMemoryDynamoTable:
    """Minimal in-memory DynamoDB Table stub for autonomous SecOps tests."""

    def __init__(self):
        self.items: dict[tuple[str, str], dict] = {}

    def get_item(self, Key: dict):
        item = self.items.get((Key["PK"], Key["SK"]))
        return {"Item": dict(item)} if item else {}

    def put_item(self, Item: dict):
        self.items[(Item["PK"], Item["SK"])] = dict(Item)
        return {}

    def query(self, **kwargs):
        idx = kwargs.get("IndexName")
        results = list(self.items.values())
        if idx == "cve-id-index":
            # Filter by cve_id stored in KeyConditionExpression
            expr = kwargs.get("KeyConditionExpression")
            target = getattr(expr, "_values", [None, None])[1]
            results = [i for i in results if i.get("cve_id") == target]
        elif idx == "status-index":
            expr = kwargs.get("KeyConditionExpression")
            target = getattr(expr, "_values", [None, None])[1]
            results = [i for i in results if i.get("status") == target]
        else:
            expr = kwargs.get("KeyConditionExpression")
            target = getattr(expr, "_values", [None, None])[1]
            results = [i for i in results if i.get("PK") == target]
        return {"Items": [dict(r) for r in results]}

    def scan(self, **kwargs):
        return {"Items": [dict(v) for v in self.items.values()]}


class _FakeSession:
    def __init__(self, table: _InMemoryDynamoTable):
        self._table = table

    def resource(self, service_name: str, region_name: str = "eu-west-3"):
        res = MagicMock()
        res.Table.return_value = self._table
        return res


def test_cve_record_validation_and_normalization():
    rec = secops.CVEVulnerabilityRecord(
        cve_id="cve-2026-42001",
        service="App Checkout",
        service_type="APP",
        severity="warn",
        status="resolved",
        feasible=True,
        ticket_urls=["https://jira.example.com/browse/SEC-101", "javascript:alert(1)", "https://jira.example.com/browse/SEC-101"],
    )
    assert rec.cve_id == "CVE-2026-42001"
    assert rec.service_type == "app"
    assert rec.severity == "MEDIUM"
    assert rec.status == "CLOSED"
    assert rec.ticket_urls == ["https://jira.example.com/browse/SEC-101"]

    with pytest.raises(ValueError):
        secops.CVEVulnerabilityRecord(cve_id="NOT-A-CVE", service="app-api")


def test_alert_detector_detects_cve_even_with_fixed_version():
    event = {
        "subtype": "bot_message",
        "username": "Trivy Scanner",
        "text": "CRITICAL vulnerability CVE-2026-9910 detected in service:order-api (openssl 3.0.1, Fixed: 3.0.14)",
    }
    parsed = parse_inbound_alert(event, known_services=["order-api"])
    assert parsed is not None
    assert parsed.source == "cve_security"
    assert parsed.severity == "CRITICAL"
    assert parsed.service == "order-api"
    assert parsed.cve_ids == ["CVE-2026-9910"]


def test_alert_detector_ignores_own_delegation_ack():
    event = {
        "subtype": "bot_message",
        "text": ":shield: *Serenity-Ops* is delegating vulnerability verification (CVE-2026-9910) for service *order-api*…",
    }
    assert parse_inbound_alert(event) is None
    assert extract_cve_ids("Check cve-2026-1111 and GHSA-abcd-1234-efgh") == ["CVE-2026-1111", "GHSA-ABCD-1234-EFGH"]


def test_lookup_cve_osv_disabled(monkeypatch):
    monkeypatch.setattr(secops.settings, "secops_enable_osv_lookup", False)
    result = secops.lookup_cve_osv("CVE-2026-12345")
    assert result["found"] is False
    assert result["enabled"] is False


def test_lookup_cve_osv_success(monkeypatch):
    monkeypatch.setattr(secops.settings, "secops_enable_osv_lookup", True)
    fake_payload = {
        "id": "CVE-2026-12345",
        "summary": "Remote code execution in example-lib",
        "database_specific": {"severity": "CRITICAL"},
        "affected": [
            {
                "package": {"ecosystem": "PyPI", "name": "example-lib"},
                "ranges": [{"events": [{"introduced": "1.0.0"}, {"fixed": "1.4.2"}]}],
            }
        ],
        "references": [{"url": "https://nvd.nist.gov/vuln/detail/CVE-2026-12345"}],
    }
    fake_resp = MagicMock()
    fake_resp.__enter__.return_value = io.BytesIO(json.dumps(fake_payload).encode("utf-8"))

    with patch("urllib.request.urlopen", return_value=fake_resp):
        result = secops.lookup_cve_osv("CVE-2026-12345")

    assert result["found"] is True
    assert result["severity_hint"] == "CRITICAL"
    assert result["has_fix"] is True
    assert "1.4.2" in result["fixed_versions"]


def test_secops_autonomous_upsert_and_history_lifecycle():
    table = _InMemoryDynamoTable()
    fake_session = _FakeSession(table)
    assumed_calls: list[tuple[str, str]] = []

    def fake_assume(role_arn: str, session_name: str):
        assumed_calls.append((role_arn, session_name))
        return fake_session

    tools = secops.create_secops_tools(
        "arn:aws:iam::123456789012:role/serenity-ops-serenity-agent-secops",
        "serenity-ops-secops-cves",
        fake_assume,
    )
    tool_map = {t.name: t for t in tools}

    with patch.object(secops.hub, "record_incident", return_value="inc-1") as mock_hub:
        # 1. Create a new feasible CRITICAL CVE
        res1 = json.loads(
            tool_map["secops_upsert_cve"].invoke(
                {
                    "cve_id": "CVE-2026-5001",
                    "service": "App Checkout",
                    "service_type": "app",
                    "severity": "CRITICAL",
                    "status": "OPEN",
                    "feasible": True,
                    "feasibility_reason": "Patched in v2.4.1",
                    "fixed_version": "2.4.1",
                    "ticket_urls": ["https://jira.example.com/browse/SEC-42"],
                    "verification_summary": "Confirmed vulnerable package in package.json.",
                }
            )
        )
        assert res1["operation"] == "created"
        assert res1["history_snapshot"]["total"] == 1
        assert res1["history_snapshot"]["new"] == 1
        assert res1["history_snapshot"]["closed"] == 0
        assert mock_hub.call_count == 1

        # 2. Update same CVE with a second ticket & close it
        res2 = json.loads(
            tool_map["secops_upsert_cve"].invoke(
                {
                    "cve_id": "CVE-2026-5001",
                    "service": "App Checkout",
                    "severity": "CRITICAL",
                    "status": "CLOSED",
                    "feasible": True,
                    "ticket_urls": ["https://github.com/org/checkout/pull/99"],
                }
            )
        )
        assert res2["operation"] == "updated"
        assert len(res2["ticket_urls"]) == 2
        assert res2["history_snapshot"]["total"] == 0
        assert res2["history_snapshot"]["new"] == 1
        assert res2["history_snapshot"]["closed"] == 1

        # 3. Get CVE confirms preserved first_seen and closed_at
        fetched = json.loads(tool_map["secops_get_cve"].invoke({"cve_id": "CVE-2026-5001", "service": "App Checkout"}))
        assert fetched["found"] is True
        assert fetched["record"]["status"] == "CLOSED"
        assert fetched["record"]["closed_at"] != ""
        assert len(fetched["record"]["ticket_urls"]) == 2

    assert assumed_calls[0][1] == "serenity-agent-secops"


def test_dynamic_tools_registers_secops_and_prompt_includes_delegation():
    fake_modules = [
        {
            "id": "serenity-secops",
            "name": "serenity-secops",
            "status": "ACTIVE",
            "version": "0.1.5",
            "agent_role_arn": "arn:aws:iam::123456789012:role/serenity-ops-serenity-agent-secops",
            "cve_table_name": "serenity-ops-secops-cves",
        }
    ]
    with patch.object(subagents.hub, "get_active_modules", return_value=fake_modules):
        tools, notes = subagents.get_dynamic_tools()

    tool_names = {t.name for t in tools}
    assert "secops_verify_cve_osv" in tool_names
    assert "secops_upsert_cve" in tool_names
    assert any("serenity-agent-secops" in n for n in notes)

    prompt = generate_system_prompt(notes)
    assert "SecOps CVE Delegation Protocol" in prompt
    assert "secops_upsert_cve" in prompt
