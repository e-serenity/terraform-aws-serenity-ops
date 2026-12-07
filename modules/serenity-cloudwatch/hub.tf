resource "aws_dynamodb_table_item" "module_registration" {
  count      = local.enable_hub ? 1 : 0
  table_name = var.serenity_ops_table_name
  hash_key   = "PK"
  range_key  = "SK"

  item = jsonencode({
    PK                  = { S = "SERENITY#MODULES" }
    SK                  = { S = "MOD#serenity-cloudwatch" }
    name                = { S = "serenity-cloudwatch" }
    status              = { S = "ACTIVE" }
    environment         = { S = var.environment }
    version             = { S = "0.1.4" }
    agent_role_arn      = { S = try(aws_iam_role.serenity_agent_cw[0].arn, "") }
    sns_topic_arn       = { S = local.has_sns_topic ? local.effective_sns_arn : "" }
    eventbridge_enabled = { BOOL = var.enable_eventbridge_ingestion }
    updated_at          = { S = timestamp() }
  })

  lifecycle {
    ignore_changes = [item]
  }
}
