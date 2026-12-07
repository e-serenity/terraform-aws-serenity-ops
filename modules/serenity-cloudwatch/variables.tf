variable "name_prefix" {
  type        = string
  description = "Prefix applied to all created CloudWatch, EventBridge, SNS, SQS, Lambda, and IAM resources"
}

variable "environment" {
  type        = string
  description = "Deployment environment name (e.g., prod, preprod, dev)"
  default     = "prod"
}

variable "tags" {
  type        = map(string)
  description = "Common tags applied to all created resources"
  default     = {}
}

variable "serenity_ops_table_name" {
  type        = string
  description = "Optional: Name of the central Serenity-Ops DynamoDB Hub table (e.g., serenity-ops-hub) to register this module and synchronize real-time alarm states"
  default     = ""
}

variable "history_retention_days" {
  type        = number
  description = "Retention period in days for CloudWatch alarm transition events stored in DynamoDB Hub via native TTL"
  default     = 90
}

variable "enable_serenity_agent" {
  type        = bool
  description = "Whether to provision the tag-scoped IAM role for serenity-agent-cw (assumed by Serenity-Bot or the Web Console only after explicit human approval)"
  default     = true
}

variable "agent_trusted_principal_arns" {
  type        = list(string)
  description = "Optional list of IAM Role ARNs allowed to assume the serenity-agent-cw role (e.g., Serenity-Bot ECS task role ARN and Web Console API Lambda role ARN). Defaults to the current AWS account root when empty."
  default     = []
}

variable "enable_eventbridge_ingestion" {
  type        = bool
  description = "Whether to provision an Amazon EventBridge rule capturing CloudWatch Alarm State Change events across the region and routing them to the module SNS topic"
  default     = true
}

variable "eventbridge_alarm_states" {
  type        = list(string)
  description = "List of CloudWatch alarm target states captured by the EventBridge ingestion rule"
  default     = ["ALARM", "OK"]
}

variable "alarm_name_prefixes" {
  type        = list(string)
  description = "Optional list of alarm name prefixes captured by the EventBridge rule. When empty, all CloudWatch alarm state changes in the region are captured."
  default     = []
}

variable "exclude_alarm_name_prefixes" {
  type        = list(string)
  description = "Optional list of alarm name prefixes excluded from Slack forwarding (e.g., Serenity-Bot self-monitoring alarms already delivered by platform-alarms) while still synchronizing state to DynamoDB Hub"
  default     = []
}

variable "create_sns_topic" {
  type        = bool
  description = "Whether to create a dedicated SNS topic receiving CloudWatch alarm notifications and EventBridge state changes"
  default     = true
}

variable "existing_sns_topic_arn" {
  type        = string
  description = "Optional ARN of an existing SNS topic to use when create_sns_topic = false"
  default     = ""
}

variable "slack_channel" {
  type        = string
  description = "Optional Slack channel ID or name (e.g., '#ops-alerts' or 'C0123456789') where CloudWatch alarm transitions are forwarded so Serenity-Bot can run automated thread RCA"
  default     = ""
}

variable "slack_secrets_arn" {
  type        = string
  description = "Optional ARN of the AWS Secrets Manager secret containing SLACK_BOT_TOKEN (can reuse Serenity-Bot's secret ARN)"
  default     = ""
}

variable "enable_slack_secrets" {
  type        = bool
  description = "Deterministic plan-time flag indicating whether slack_secrets_arn is provided (set automatically by the root module when coupled with Serenity-Bot)"
  default     = true
}

variable "metric_alarms" {
  type = map(object({
    metric_name          = string
    namespace            = string
    threshold            = number
    comparison_operator  = optional(string, "GreaterThanOrEqualToThreshold")
    evaluation_periods   = optional(number, 2)
    datapoints_to_alarm  = optional(number, null)
    period               = optional(number, 60)
    statistic            = optional(string, "Average")
    extended_statistic   = optional(string, null)
    treat_missing_data   = optional(string, "missing")
    alarm_description    = optional(string, "")
    dimensions           = optional(map(string), {})
    actions_enabled      = optional(bool, true)
    send_ok_notification = optional(bool, true)
    alarm_actions        = optional(list(string), null)
    ok_actions           = optional(list(string), null)
  }))
  description = "Optional map of declarative CloudWatch metric alarms provisioned by Terraform and tagged ManagedBy=serenity-ops"
  default     = {}
}
