output "cve_table_name" {
  description = "Name of the dedicated DynamoDB table storing verified CVEs and daily history snapshots"
  value       = aws_dynamodb_table.cves.name
}

output "cve_table_arn" {
  description = "ARN of the dedicated DynamoDB table storing verified CVEs and daily history snapshots"
  value       = aws_dynamodb_table.cves.arn
}

output "agent_role_arn" {
  description = "ARN of the scoped IAM role serenity-agent-secops for AI orchestrator delegation and Web Console reads (null when enable_serenity_agent = false)"
  value       = try(aws_iam_role.serenity_agent_secops[0].arn, null)
}
