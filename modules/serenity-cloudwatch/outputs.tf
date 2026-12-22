output "agent_role_arn" {
  description = "ARN of the tag-scoped IAM role serenity-agent-cw for AI orchestrator and Web Console delegation (null when enable_serenity_agent = false)"
  value       = try(aws_iam_role.serenity_agent_cw[0].arn, null)
}

output "sns_topic_arn" {
  description = "Effective ARN of the SNS topic receiving CloudWatch alarm events (null when disabled)"
  value       = local.has_sns_topic ? local.effective_sns_arn : null
}

output "eventbridge_rule_arn" {
  description = "ARN of the EventBridge rule capturing CloudWatch Alarm State Change events (null when enable_eventbridge_ingestion = false)"
  value       = try(aws_cloudwatch_event_rule.alarm_state_change[0].arn, null)
}

output "alarm_router_lambda_arn" {
  description = "ARN of the serverless ARM64 Lambda synchronizing alarms to DynamoDB Hub and Slack (null when neither Hub nor Slack routing is active)"
  value       = try(aws_lambda_function.alarm_router[0].arn, null)
}

output "alarm_router_dlq_arn" {
  description = "ARN of the Dead-Letter Queue (DLQ) for failed CloudWatch alarm routing invocations (null when router Lambda is disabled)"
  value       = try(aws_sqs_queue.alarm_router_dlq[0].arn, null)
}

output "custom_metric_alarm_arns" {
  description = "Map of alarm names to ARNs for declarative CloudWatch metric alarms provisioned via var.metric_alarms"
  value       = { for k, v in aws_cloudwatch_metric_alarm.this : k => v.arn }
}
