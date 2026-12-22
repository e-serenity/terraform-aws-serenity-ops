from app.core import confirmations, hub, subagents


def test_confirmations_lifecycle():
    called = []

    def dummy_callback():
        called.append(True)
        return "Success"

    action_id = confirmations.register_pending(
        agent_name="serenity-agent-cw",
        action_name="put_metric_alarm",
        target="HighCPU",
        details="Create alarm for CPU > 85%",
        callback=dummy_callback,
        incident_id="inc-test-123"
    )

    assert action_id is not None
    action = confirmations.pop_pending(action_id)
    assert action is not None
    assert action["agent"] == "serenity-agent-cw"
    assert action["target"] == "HighCPU"

    # Execution
    result = confirmations.execute_pending(action, approved_by="test-user")
    assert result == "Success"
    assert called == [True]


def test_slack_approval_blocks():
    blocks = confirmations.create_slack_approval_blocks(
        action_id="test-action-id",
        summary="Action summary here",
        incident_id="inc-123"
    )
    assert len(blocks) >= 2
    assert blocks[0]["type"] == "section"
    assert blocks[1]["type"] == "actions"

    # Check button action IDs
    buttons = blocks[1]["elements"]
    action_ids = [btn["action_id"] for btn in buttons]
    assert "serenity_confirm" in action_ids
    assert "serenity_cancel" in action_ids


def test_dynamic_tools_no_modules(monkeypatch):
    monkeypatch.setattr(hub, "get_active_modules", lambda: [])
    tools, descriptions = subagents.get_dynamic_tools()
    assert len(tools) == 0
    assert len(descriptions) == 1
    assert "investigator" in descriptions[0]


def test_dynamic_tools_with_ses(monkeypatch):
    monkeypatch.setattr(hub, "get_active_modules", lambda: [
        {"id": "serenity-ses", "name": "serenity-ses", "status": "ACTIVE", "agent_role_arn": "arn:aws:iam::123:role/serenity-agent-ses"}
    ])
    tools, descriptions = subagents.get_dynamic_tools()
    assert len(tools) == 1
    assert tools[0].name == "ses_suppress_destination"
    assert any("serenity-agent-ses" in desc for desc in descriptions)


def test_dynamic_tools_with_cloudwatch_and_callbacks(monkeypatch):
    from unittest.mock import MagicMock

    role_arn = "arn:aws:iam::123456789012:role/serenity-agent-cw"
    monkeypatch.setattr(
        hub,
        "get_active_modules",
        lambda: [
            {
                "id": "serenity-cloudwatch",
                "name": "serenity-cloudwatch",
                "status": "ACTIVE",
                "agent_role_arn": role_arn,
            }
        ],
    )
    monkeypatch.setattr(hub, "record_incident", lambda **kw: "inc-cw-001")

    tools, descriptions = subagents.get_dynamic_tools()
    tool_map = {t.name: t for t in tools}
    assert "cw_create_metric_alarm" in tool_map
    assert "cw_delete_metric_alarm" in tool_map
    assert any("serenity-agent-cw" in desc for desc in descriptions)

    # Test invoking tools stages pending HITL actions without mutating AWS directly
    create_out = tool_map["cw_create_metric_alarm"].invoke(
        {
            "alarm_name": "order-api-cpu",
            "metric_name": "CPUUtilization",
            "namespace": "AWS/ECS",
            "threshold": 85.0,
            "dimensions": {"ClusterName": "prod", "ServiceName": "order-api"},
            "alarm_description": "Order API CPU > 85%",
        }
    )
    assert "human approval" in create_out

    delete_out = tool_map["cw_delete_metric_alarm"].invoke(
        {"alarm_name": "order-api-cpu", "reason": "Cleanup test"}
    )
    assert "human approval" in delete_out

    mock_cw = MagicMock()
    mock_session = MagicMock()
    mock_session.client.return_value = mock_cw
    monkeypatch.setattr(subagents, "assume_subagent_role", lambda arn, session_name="s": mock_session)

    # Test persisted callback reconstruction for PutMetricAlarm (with dimensions)
    put_cb = subagents.rebuild_persisted_callback(
        {
            "role_arn": role_arn,
            "action": "put_metric_alarm",
            "target": "order-api-cpu",
            "action_params": {
                "alarm_name": "order-api-cpu",
                "metric_name": "CPUUtilization",
                "namespace": "AWS/ECS",
                "threshold": "85.0",
                "dimensions": {"ClusterName": "prod", "ServiceName": "order-api"},
                "alarm_description": "Order API CPU > 85%",
            },
        }
    )
    assert put_cb is not None
    res_put = put_cb()
    assert "order-api-cpu" in res_put
    put_kwargs = mock_cw.put_metric_alarm.call_args.kwargs
    assert put_kwargs["Tags"] == [{"Key": "ManagedBy", "Value": "serenity-ops"}]
    assert {"Name": "ServiceName", "Value": "order-api"} in put_kwargs["Dimensions"]
    assert put_kwargs["AlarmDescription"] == "Order API CPU > 85%"

    # Test persisted callback reconstruction for DeleteAlarms
    del_cb = subagents.rebuild_persisted_callback(
        {
            "role_arn": role_arn,
            "action": "delete_alarms",
            "target": "order-api-cpu",
            "action_params": {"alarm_name": "order-api-cpu"},
        }
    )
    assert del_cb is not None
    res_del = del_cb()
    assert "deleted" in res_del
    mock_cw.delete_alarms.assert_called_once_with(AlarmNames=["order-api-cpu"])


def test_format_application_context():
    from app.llm.orchestrator import format_application_context, generate_system_prompt

    ctx = {
        "organization_name": "ACME Corp",
        "business_domain": "Fintech / Payments",
        "architecture_summary": "Microservices on AWS ECS with RDS Aurora",
        "services": [
            {
                "name": "payment-api",
                "tech_stack": "Go / Gin / PostgreSQL",
                "repository": "github.com/acme/payment-api",
                "log_group": "/aws/ecs/payment-api",
                "criticality": "HIGH",
            }
        ],
        "runbooks": {
            "PaymentGateway5XX": "https://wiki.acme.com/runbooks/payment-5xx"
        },
    }

    formatted = format_application_context(ctx)
    assert "ACME Corp" in formatted
    assert "Fintech / Payments" in formatted
    assert "payment-api" in formatted
    assert "github.com/acme/payment-api" in formatted
    assert "https://wiki.acme.com/runbooks/payment-5xx" in formatted

    prompt = generate_system_prompt(["- serenity-agent-investigator"], app_context=ctx)
    assert "ACME Corp" in prompt
    assert "payment-api" in prompt

