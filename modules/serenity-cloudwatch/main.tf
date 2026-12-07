data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

locals {
  enable_hub           = trimspace(var.serenity_ops_table_name) != ""
  enable_slack         = trimspace(var.slack_channel) != "" && var.enable_slack_secrets
  has_sns_topic        = var.create_sns_topic || trimspace(var.existing_sns_topic_arn) != ""
  enable_alarm_router  = local.has_sns_topic && (local.enable_hub || local.enable_slack)
  effective_sns_arn    = var.create_sns_topic ? aws_sns_topic.alarms[0].arn : trimspace(var.existing_sns_topic_arn)
  direct_sns_on_alarms = !var.enable_eventbridge_ingestion && local.has_sns_topic

  common_tags = merge(var.tags, {
    Module    = "serenity-cloudwatch"
    ManagedBy = "serenity-ops"
  })

  eventbridge_detail = merge(
    {
      state = {
        value = var.eventbridge_alarm_states
      }
    },
    length(var.alarm_name_prefixes) > 0 ? {
      alarmName = [for p in var.alarm_name_prefixes : { prefix = p }]
    } : {}
  )
}

# ------------------------------------------------------------------------------
# Central SNS Topic for CloudWatch Alarm Ingestion
# ------------------------------------------------------------------------------

resource "aws_sns_topic" "alarms" {
  count = var.create_sns_topic ? 1 : 0

  name = "${var.name_prefix}-cloudwatch-alarms"
  tags = local.common_tags
}

data "aws_iam_policy_document" "alarms_sns_topic" {
  count = var.create_sns_topic ? 1 : 0

  statement {
    sid     = "AllowEventBridgePublish"
    effect  = "Allow"
    actions = ["sns:Publish"]

    principals {
      type        = "Service"
      identifiers = ["events.amazonaws.com"]
    }

    resources = [aws_sns_topic.alarms[0].arn]

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }

  statement {
    sid     = "AllowCloudWatchAlarmsPublish"
    effect  = "Allow"
    actions = ["sns:Publish"]

    principals {
      type        = "Service"
      identifiers = ["cloudwatch.amazonaws.com"]
    }

    resources = [aws_sns_topic.alarms[0].arn]

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

resource "aws_sns_topic_policy" "alarms" {
  count = var.create_sns_topic ? 1 : 0

  arn    = aws_sns_topic.alarms[0].arn
  policy = data.aws_iam_policy_document.alarms_sns_topic[0].json
}

# ------------------------------------------------------------------------------
# EventBridge CloudWatch Alarm State Change Ingestion
# ------------------------------------------------------------------------------

resource "aws_cloudwatch_event_rule" "alarm_state_change" {
  count = var.enable_eventbridge_ingestion ? 1 : 0

  name        = "${var.name_prefix}-cw-alarm-state-change"
  description = "Captures CloudWatch Alarm State Change events for Serenity-Ops Hub sync and Slack RCA dispatch"

  event_pattern = jsonencode({
    source      = ["aws.cloudwatch"]
    detail-type = ["CloudWatch Alarm State Change"]
    detail      = local.eventbridge_detail
  })

  tags = local.common_tags
}

resource "aws_cloudwatch_event_target" "sns" {
  count = var.enable_eventbridge_ingestion && local.has_sns_topic ? 1 : 0

  rule      = aws_cloudwatch_event_rule.alarm_state_change[0].name
  target_id = "SerenityCloudWatchAlarmsSNS"
  arn       = local.effective_sns_arn
}

# ------------------------------------------------------------------------------
# Optional Declarative CloudWatch Metric Alarms
# ------------------------------------------------------------------------------

resource "aws_cloudwatch_metric_alarm" "this" {
  for_each = var.metric_alarms

  alarm_name          = each.key
  alarm_description   = each.value.alarm_description
  comparison_operator = each.value.comparison_operator
  evaluation_periods  = each.value.evaluation_periods
  datapoints_to_alarm = each.value.datapoints_to_alarm
  metric_name         = each.value.metric_name
  namespace           = each.value.namespace
  period              = each.value.period
  statistic           = each.value.extended_statistic == null ? each.value.statistic : null
  extended_statistic  = each.value.extended_statistic
  threshold           = each.value.threshold
  treat_missing_data  = each.value.treat_missing_data
  dimensions          = each.value.dimensions
  actions_enabled     = each.value.actions_enabled

  alarm_actions = each.value.alarm_actions != null ? each.value.alarm_actions : (
    local.direct_sns_on_alarms ? [local.effective_sns_arn] : []
  )
  ok_actions = each.value.ok_actions != null ? each.value.ok_actions : (
    local.direct_sns_on_alarms && each.value.send_ok_notification ? [local.effective_sns_arn] : []
  )

  tags = local.common_tags
}
