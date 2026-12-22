"""AWS Lambda function routing CloudWatch Alarm State Changes to Serenity-Ops Hub and Slack.

Supports both:
1. Amazon EventBridge "CloudWatch Alarm State Change" events (delivered via SNS or direct invocation).
2. Native Amazon CloudWatch Alarm SNS notification payloads.

When SERENITY_OPS_TABLE_NAME is set, upserts real-time alarm state (PK='MOD#serenity-cw', SK='ALARM#<name>')
and records a TTL-bounded transition event in DynamoDB Hub.
When SLACK_CHANNEL and SECRETS_ARN are set (and the alarm name does not match EXCLUDE_ALARM_PREFIXES),
posts a formatted Block Kit alert to Slack so Serenity-Bot automatically runs thread RCA.
"""

import json
import logging
import os
import time
import urllib.error
import urllib.request
from typing import Any
import boto3

logger = logging.getLogger()
logger.setLevel(logging.INFO)

AWS_REGION = os.environ.get("AWS_REGION", os.environ.get("AWS_DEFAULT_REGION", "eu-west-3"))
HUB_TABLE_NAME = os.environ.get("SERENITY_OPS_TABLE_NAME", "").strip()
RETENTION_DAYS = int(os.environ.get("HISTORY_RETENTION_DAYS", "90"))
SECRETS_ARN = os.environ.get("SECRETS_ARN", "").strip()
SLACK_CHANNEL = os.environ.get("SLACK_CHANNEL", "").strip()
EXCLUDE_PREFIXES = tuple(
    p.strip() for p in os.environ.get("EXCLUDE_ALARM_PREFIXES", "").split(",") if p.strip()
)

_OP_SYMBOLS = {
    "GreaterThanOrEqualToThreshold": ">=",
    "GreaterThanThreshold": ">",
    "LessThanThreshold": "<",
    "LessThanOrEqualToThreshold": "<=",
}

_cached_slack_token: str | None = None


def _get_dynamodb_table(table_name: str):
    return boto3.resource("dynamodb", region_name=AWS_REGION).Table(table_name)


def get_slack_bot_token() -> str | None:
    global _cached_slack_token
    if _cached_slack_token:
        return _cached_slack_token

    secret_arn = os.environ.get("SECRETS_ARN", SECRETS_ARN).strip()
    if not secret_arn:
        return None

    try:
        client = boto3.client("secretsmanager", region_name=AWS_REGION)
        resp = client.get_secret_value(SecretId=secret_arn)
        secret_data = json.loads(resp.get("SecretString", "{}"))
        token = secret_data.get("SLACK_BOT_TOKEN", "").strip()
        if token and token != "to-fill-manually":
            _cached_slack_token = token
            return _cached_slack_token
        logger.warning("SLACK_BOT_TOKEN in Secrets Manager is empty or placeholder.")
        return None
    except Exception as exc:
        logger.error("Failed to retrieve SLACK_BOT_TOKEN from Secrets Manager: %s", exc)
        return None


def normalize_alarm_payload(raw_payload: dict[str, Any], fallback_subject: str = "") -> dict[str, str]:
    """Normalizes EventBridge CloudWatch Alarm State Change or direct CloudWatch SNS JSON."""
    if raw_payload.get("source") == "aws.cloudwatch" or "detail" in raw_payload:
        detail = raw_payload.get("detail") or {}
        state_obj = detail.get("state") or {}
        prev_obj = detail.get("previousState") or {}
        config_obj = detail.get("configuration") or {}
        metrics = config_obj.get("metrics") or []

        namespace = "AWS/Custom"
        metric_name = "CompositeOrExpression"
        for m in metrics:
            metric_stat = (m or {}).get("metricStat") or {}
            metric_meta = metric_stat.get("metric") or {}
            if metric_meta.get("name"):
                metric_name = str(metric_meta["name"])
                namespace = str(metric_meta.get("namespace") or "AWS/Custom")
                break

        threshold_str = ""
        reason_data_raw = state_obj.get("reasonData")
        if isinstance(reason_data_raw, str) and reason_data_raw.strip():
            try:
                reason_data = json.loads(reason_data_raw)
                if "threshold" in reason_data:
                    threshold_str = f"threshold {reason_data['threshold']}"
            except Exception:
                pass

        ts = str(state_obj.get("timestamp") or raw_payload.get("time") or time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))
        return {
            "alarm_name": str(detail.get("alarmName") or fallback_subject or "unknown-alarm"),
            "new_state": str(state_obj.get("value") or "ALARM"),
            "old_state": str(prev_obj.get("value") or "OK"),
            "reason": str(state_obj.get("reason") or ""),
            "description": str(config_obj.get("description") or ""),
            "namespace": namespace,
            "metric_name": metric_name,
            "threshold": threshold_str,
            "timestamp": ts,
        }

    trigger = raw_payload.get("Trigger") or {}
    comp_op = str(trigger.get("ComparisonOperator") or "")
    op_symbol = _OP_SYMBOLS.get(comp_op, comp_op)
    thresh_val = trigger.get("Threshold")
    threshold_str = f"{op_symbol} {thresh_val}".strip() if thresh_val is not None else ""

    ts = str(
        raw_payload.get("StateChangeTime")
        or time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    )
    return {
        "alarm_name": str(raw_payload.get("AlarmName") or fallback_subject or "unknown-alarm"),
        "new_state": str(raw_payload.get("NewStateValue") or "ALARM"),
        "old_state": str(raw_payload.get("OldStateValue") or "OK"),
        "reason": str(raw_payload.get("NewStateReason") or ""),
        "description": str(raw_payload.get("AlarmDescription") or ""),
        "namespace": str(trigger.get("Namespace") or "AWS/Custom"),
        "metric_name": str(trigger.get("MetricName") or "Metric"),
        "threshold": threshold_str,
        "timestamp": ts,
    }


def sync_alarm_to_hub(normalized: dict[str, str], table_name: str, retention_days: int) -> bool:
    """Upserts current alarm state and writes a TTL transition event into DynamoDB Hub."""
    if not table_name:
        return False

    try:
        table = _get_dynamodb_table(table_name)
        alarm_name = normalized["alarm_name"]
        updated_iso = normalized["timestamp"][:19]
        ttl_epoch = int(time.time()) + (retention_days * 86400)

        table.put_item(
            Item={
                "PK": "MOD#serenity-cw",
                "SK": f"ALARM#{alarm_name}",
                "name": alarm_name,
                "state": normalized["new_state"],
                "previous_state": normalized["old_state"],
                "namespace": normalized["namespace"],
                "metric": normalized["metric_name"],
                "threshold": normalized["threshold"] or "Configured",
                "reason": normalized["reason"][:1000],
                "description": normalized["description"][:500],
                "updated_at": updated_iso,
            }
        )

        table.put_item(
            Item={
                "PK": "MOD#serenity-cw",
                "SK": f"EVENT#{updated_iso}#{alarm_name}",
                "alarm_name": alarm_name,
                "new_state": normalized["new_state"],
                "old_state": normalized["old_state"],
                "namespace": normalized["namespace"],
                "metric": normalized["metric_name"],
                "reason": normalized["reason"][:1000],
                "timestamp": updated_iso,
                "ttl": ttl_epoch,
            }
        )
        return True
    except Exception as exc:
        logger.error("Failed to synchronize alarm '%s' to DynamoDB Hub: %s", normalized.get("alarm_name"), exc)
        return False


def post_alarm_to_slack(normalized: dict[str, str], channel: str, token: str) -> bool:
    """Formats and posts a CloudWatch alarm notification to Slack for Serenity-Bot RCA."""
    alarm_name = normalized["alarm_name"]
    new_state = normalized["new_state"]
    old_state = normalized["old_state"]
    namespace = normalized["namespace"]
    metric_name = normalized["metric_name"]
    reason = normalized["reason"]
    desc = normalized["description"]
    timestamp = normalized["timestamp"]

    is_alarm = new_state == "ALARM"
    emoji = ":rotating_light:" if is_alarm else (":white_check_mark:" if new_state == "OK" else ":warning:")

    # Keep "alarm:" and "CloudWatch" keywords so Serenity-Bot's alert_detector triggers automated RCA
    header_text = f"{emoji} *alarm: [{new_state}] CloudWatch Alarm State Change*"
    fields = [
        {"type": "mrkdwn", "text": f"*Alarm Name:*\n`{alarm_name}`"},
        {"type": "mrkdwn", "text": f"*State Transition:*\n`{old_state}` ➔ *{new_state}*"},
    ]
    if metric_name and namespace:
        fields.append({"type": "mrkdwn", "text": f"*Metric:*\n`{namespace}/{metric_name}`"})
    if timestamp:
        fields.append({"type": "mrkdwn", "text": f"*Timestamp:*\n{timestamp}"},)

    blocks: list[dict[str, Any]] = [
        {"type": "section", "text": {"type": "mrkdwn", "text": header_text}},
        {"type": "section", "fields": fields},
    ]
    if desc:
        blocks.append(
            {
                "type": "context",
                "elements": [{"type": "mrkdwn", "text": f"ℹ️ *Description:* {desc[:300]}"}],
            }
        )
    if reason:
        blocks.append(
            {
                "type": "section",
                "text": {"type": "mrkdwn", "text": f"*Reason:*\n```{reason[:1200]}```"},
            }
        )

    payload = {
        "channel": channel,
        "text": f"{emoji} alarm: [{new_state}] CloudWatch Alarm {alarm_name} — {reason[:200]}",
        "blocks": blocks,
    }

    req = urllib.request.Request(
        "https://slack.com/api/chat.postMessage",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "Authorization": f"Bearer {token}",
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            resp_json = json.loads(resp.read().decode("utf-8"))
            if not resp_json.get("ok"):
                logger.error("Slack chat.postMessage returned error: %s", resp_json)
                return False
            logger.info("Delivered CloudWatch alarm '%s' (%s) to Slack channel '%s'", alarm_name, new_state, channel)
            return True
    except urllib.error.URLError as err:
        logger.error("HTTP request to Slack failed: %s", err)
        return False


def _extract_records(event: dict[str, Any]) -> list[tuple[dict[str, Any], str]]:
    """Extracts raw alarm payloads from SNS records or direct EventBridge invocations."""
    if "Records" in event:
        extracted: list[tuple[dict[str, Any], str]] = []
        for record in event.get("Records", []):
            sns_data = record.get("Sns") or {}
            subject = str(sns_data.get("Subject") or "CloudWatch Alarm Notification")
            raw_msg = sns_data.get("Message", "")
            try:
                parsed = json.loads(raw_msg) if isinstance(raw_msg, str) else raw_msg
                if not isinstance(parsed, dict):
                    parsed = {"AlarmName": subject, "NewStateReason": str(raw_msg)}
            except Exception:
                parsed = {"AlarmName": subject, "NewStateReason": str(raw_msg)}
            extracted.append((parsed, subject))
        return extracted

    if isinstance(event, dict) and (event.get("source") == "aws.cloudwatch" or "AlarmName" in event or "detail" in event):
        return [(event, "CloudWatch Alarm Notification")]

    return []


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    table_name = os.environ.get("SERENITY_OPS_TABLE_NAME", HUB_TABLE_NAME).strip()
    retention_days = int(os.environ.get("HISTORY_RETENTION_DAYS", str(RETENTION_DAYS)))
    slack_channel = os.environ.get("SLACK_CHANNEL", SLACK_CHANNEL).strip()
    exclude_raw = os.environ.get("EXCLUDE_ALARM_PREFIXES")
    exclude_prefixes = (
        tuple(p.strip() for p in exclude_raw.split(",") if p.strip())
        if exclude_raw is not None
        else EXCLUDE_PREFIXES
    )

    records = _extract_records(event)
    if not records:
        return {"status": "noop", "processed": 0}

    slack_token = get_slack_bot_token() if slack_channel else None
    hub_synced = 0
    slack_sent = 0

    for raw_payload, subject in records:
        normalized = normalize_alarm_payload(raw_payload, fallback_subject=subject)
        alarm_name = normalized["alarm_name"]

        if table_name and sync_alarm_to_hub(normalized, table_name, retention_days):
            hub_synced += 1

        is_excluded_from_slack = bool(exclude_prefixes and alarm_name.startswith(exclude_prefixes))
        if slack_channel and slack_token and not is_excluded_from_slack:
            if post_alarm_to_slack(normalized, slack_channel, slack_token):
                slack_sent += 1

    return {
        "status": "ok",
        "processed": len(records),
        "hub_synced": hub_synced,
        "slack_sent": slack_sent,
    }
