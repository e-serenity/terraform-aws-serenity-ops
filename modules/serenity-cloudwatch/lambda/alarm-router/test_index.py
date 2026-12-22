import json
from unittest.mock import MagicMock

import pytest

import index as router


@pytest.fixture(autouse=True)
def reset_router_state(monkeypatch):
    router._cached_slack_token = None
    monkeypatch.setenv("SERENITY_OPS_TABLE_NAME", "")
    monkeypatch.setenv("HISTORY_RETENTION_DAYS", "30")
    monkeypatch.setenv("SLACK_CHANNEL", "")
    monkeypatch.setenv("SECRETS_ARN", "")
    monkeypatch.setenv("EXCLUDE_ALARM_PREFIXES", "")


def test_normalize_eventbridge_alarm_state_change():
    eb_event = {
        "version": "0",
        "source": "aws.cloudwatch",
        "detail-type": "CloudWatch Alarm State Change",
        "time": "2026-12-07T11:30:00Z",
        "detail": {
            "alarmName": "prod-order-api-high-5xx",
            "state": {
                "value": "ALARM",
                "reason": "Threshold Crossed: 12.0 >= 5.0",
                "reasonData": json.dumps({"version": "1.0", "threshold": 5.0}),
                "timestamp": "2026-12-07T11:30:15.000+0000",
            },
            "previousState": {"value": "OK"},
            "configuration": {
                "description": "High 5XX error rate on order-api",
                "metrics": [
                    {
                        "id": "m1",
                        "metricStat": {
                            "metric": {
                                "namespace": "AWS/ApplicationELB",
                                "name": "HTTPCode_Target_5XX_Count",
                            }
                        },
                    }
                ],
            },
        },
    }

    norm = router.normalize_alarm_payload(eb_event)
    assert norm["alarm_name"] == "prod-order-api-high-5xx"
    assert norm["new_state"] == "ALARM"
    assert norm["old_state"] == "OK"
    assert norm["namespace"] == "AWS/ApplicationELB"
    assert norm["metric_name"] == "HTTPCode_Target_5XX_Count"
    assert norm["threshold"] == "threshold 5.0"
    assert "High 5XX" in norm["description"]


def test_normalize_native_sns_cloudwatch_payload():
    sns_alarm = {
        "AlarmName": "rds-cpu-saturation",
        "AlarmDescription": "Primary Aurora CPU > 85%",
        "NewStateValue": "ALARM",
        "OldStateValue": "OK",
        "NewStateReason": "Threshold Crossed: 92.4 >= 85.0",
        "StateChangeTime": "2026-12-07T12:00:00.000+0000",
        "Trigger": {
            "MetricName": "CPUUtilization",
            "Namespace": "AWS/RDS",
            "ComparisonOperator": "GreaterThanOrEqualToThreshold",
            "Threshold": 85.0,
        },
    }

    norm = router.normalize_alarm_payload(sns_alarm)
    assert norm["alarm_name"] == "rds-cpu-saturation"
    assert norm["new_state"] == "ALARM"
    assert norm["namespace"] == "AWS/RDS"
    assert norm["metric_name"] == "CPUUtilization"
    assert norm["threshold"] == ">= 85.0"


def test_handler_syncs_hub_and_posts_to_slack(monkeypatch):
    monkeypatch.setenv("SERENITY_OPS_TABLE_NAME", "serenity-ops-hub")
    monkeypatch.setenv("SLACK_CHANNEL", "#ops-alerts")
    monkeypatch.setenv("SECRETS_ARN", "arn:aws:secretsmanager:eu-west-3:123456789012:secret:bot")

    put_items = []
    mock_table = MagicMock()
    mock_table.put_item.side_effect = lambda Item: put_items.append(Item)
    monkeypatch.setattr(router, "_get_dynamodb_table", lambda name: mock_table)

    mock_sm = MagicMock()
    mock_sm.get_secret_value.return_value = {
        "SecretString": json.dumps({"SLACK_BOT_TOKEN": "xoxb-valid-test-token"})
    }
    monkeypatch.setattr(router.boto3, "client", lambda svc, **kw: mock_sm)

    posted_requests = []

    def fake_urlopen(req, timeout=10):
        posted_requests.append(json.loads(req.data.decode("utf-8")))
        resp = MagicMock()
        resp.read.return_value = b'{"ok": true}'
        resp.__enter__.return_value = resp
        return resp

    monkeypatch.setattr(router.urllib.request, "urlopen", fake_urlopen)

    sns_wrapped_eb = {
        "Records": [
            {
                "Sns": {
                    "Subject": "CloudWatch Alarm",
                    "Message": json.dumps(
                        {
                            "source": "aws.cloudwatch",
                            "detail": {
                                "alarmName": "checkout-high-latency",
                                "state": {
                                    "value": "ALARM",
                                    "reason": "p99 > 2s",
                                    "timestamp": "2026-12-07T12:15:00Z",
                                },
                                "previousState": {"value": "OK"},
                                "configuration": {
                                    "metrics": [
                                        {
                                            "metricStat": {
                                                "metric": {
                                                    "namespace": "AWS/ApiGateway",
                                                    "name": "Latency",
                                                }
                                            }
                                        }
                                    ]
                                },
                            },
                        }
                    ),
                }
            }
        ]
    }

    res = router.handler(sns_wrapped_eb, None)
    assert res == {"status": "ok", "processed": 1, "hub_synced": 1, "slack_sent": 1}

    assert len(put_items) == 2
    state_item = next(it for it in put_items if it["SK"].startswith("ALARM#"))
    event_item = next(it for it in put_items if it["SK"].startswith("EVENT#"))
    assert state_item["PK"] == "MOD#serenity-cw"
    assert state_item["SK"] == "ALARM#checkout-high-latency"
    assert state_item["state"] == "ALARM"
    assert state_item["namespace"] == "AWS/ApiGateway"
    assert "ttl" in event_item

    assert len(posted_requests) == 1
    assert posted_requests[0]["channel"] == "#ops-alerts"
    assert "alarm:" in posted_requests[0]["text"]
    assert "CloudWatch" in posted_requests[0]["text"]


def test_handler_excludes_platform_prefix_from_slack_but_syncs_hub(monkeypatch):
    monkeypatch.setenv("SERENITY_OPS_TABLE_NAME", "serenity-ops-hub")
    monkeypatch.setenv("SLACK_CHANNEL", "#ops-alerts")
    monkeypatch.setenv("SECRETS_ARN", "arn:aws:secretsmanager:eu-west-3:123456789012:secret:bot")
    monkeypatch.setenv("EXCLUDE_ALARM_PREFIXES", "serenity-bot-preprod-")

    mock_table = MagicMock()
    monkeypatch.setattr(router, "_get_dynamodb_table", lambda name: mock_table)
    monkeypatch.setattr(router, "get_slack_bot_token", lambda: "xoxb-valid-token")

    slack_calls = []
    monkeypatch.setattr(
        router,
        "post_alarm_to_slack",
        lambda norm, ch, tok: slack_calls.append(norm["alarm_name"]) or True,
    )

    event = {
        "source": "aws.cloudwatch",
        "detail": {
            "alarmName": "serenity-bot-preprod-ecs-high-cpu",
            "state": {"value": "ALARM", "reason": "CPU > 85%"},
            "previousState": {"value": "OK"},
        },
    }

    res = router.handler(event, None)
    assert res == {"status": "ok", "processed": 1, "hub_synced": 1, "slack_sent": 0}
    assert slack_calls == []
    assert mock_table.put_item.call_count == 2


def test_placeholder_secret_skips_slack_cleanly(monkeypatch):
    monkeypatch.setenv("SLACK_CHANNEL", "#ops-alerts")
    monkeypatch.setenv("SECRETS_ARN", "arn:aws:secretsmanager:eu-west-3:123456789012:secret:bot")

    mock_sm = MagicMock()
    mock_sm.get_secret_value.return_value = {
        "SecretString": json.dumps({"SLACK_BOT_TOKEN": "to-fill-manually"})
    }
    monkeypatch.setattr(router.boto3, "client", lambda svc, **kw: mock_sm)

    assert router.get_slack_bot_token() is None
