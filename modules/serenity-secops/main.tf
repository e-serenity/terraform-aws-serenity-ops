data "aws_caller_identity" "current" {}

locals {
  enable_hub     = trimspace(var.serenity_ops_table_name) != ""
  cve_table_name = trimspace(var.cve_table_name) != "" ? trimspace(var.cve_table_name) : "${var.name_prefix}-secops-cves"

  common_tags = merge(var.tags, {
    Module    = "serenity-secops"
    ManagedBy = "serenity-ops"
  })
}
