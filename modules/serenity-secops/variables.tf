variable "name_prefix" {
  description = "Prefix applied to all created Serenity-SecOps DynamoDB and IAM resources"
  type        = string
  default     = "serenity-ops"
}

variable "environment" {
  description = "Deployment environment registered in Serenity-Ops Hub (e.g., dev, preprod, prod)"
  type        = string
  default     = "preprod"
}

variable "serenity_ops_table_name" {
  description = "Optional Serenity-Ops DynamoDB Hub table name for auto-discovery registration (leave empty '' for standalone mode)"
  type        = string
  default     = ""
}

variable "cve_table_name" {
  description = "Optional custom name for the dedicated CVE tracking DynamoDB table (defaults to '<name_prefix>-secops-cves')"
  type        = string
  default     = ""
}

variable "enable_pitr" {
  description = "Enable Point-in-Time Recovery (PITR) on the dedicated CVE DynamoDB table"
  type        = bool
  default     = false
}

variable "deletion_protection_enabled" {
  description = "Enable deletion protection on the dedicated CVE DynamoDB table"
  type        = bool
  default     = false
}

variable "enable_serenity_agent" {
  description = "Provision the scoped IAM role serenity-agent-secops for autonomous CVE verification and DynamoDB updates by Serenity-Bot and Dashboard API read access"
  type        = bool
  default     = true
}

variable "agent_trusted_principal_arns" {
  description = "Optional list of IAM principal ARNs allowed to assume serenity-agent-secops (defaults to the current AWS account root when empty; restrict to Serenity-Bot ECS task role ARN and Core Dashboard API role ARN in production)"
  type        = list(string)
  default     = []
}

variable "tags" {
  description = "Additional tags applied to all resources created by this module"
  type        = map(string)
  default     = {}
}
