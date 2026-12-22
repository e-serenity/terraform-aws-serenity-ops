resource "aws_dynamodb_table_item" "module_registration" {
  count      = local.enable_hub ? 1 : 0
  table_name = var.serenity_ops_table_name
  hash_key   = "PK"
  range_key  = "SK"

  item = jsonencode({
    PK             = { S = "SERENITY#MODULES" }
    SK             = { S = "MOD#serenity-secops" }
    name           = { S = "serenity-secops" }
    status         = { S = "ACTIVE" }
    environment    = { S = var.environment }
    version        = { S = "0.1.5" }
    agent_role_arn = { S = try(aws_iam_role.serenity_agent_secops[0].arn, "") }
    cve_table_name = { S = aws_dynamodb_table.cves.name }
    cve_table_arn  = { S = aws_dynamodb_table.cves.arn }
    updated_at     = { S = timestamp() }
  })

  lifecycle {
    ignore_changes = [item]
  }
}
