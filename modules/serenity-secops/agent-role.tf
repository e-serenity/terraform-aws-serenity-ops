data "aws_iam_policy_document" "agent_assume_role" {
  count = var.enable_serenity_agent ? 1 : 0

  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type = "AWS"
      identifiers = length(var.agent_trusted_principal_arns) > 0 ? var.agent_trusted_principal_arns : [
        "arn:aws:iam::${data.aws_caller_identity.current.account_id}:root"
      ]
    }
  }
}

resource "aws_iam_role" "serenity_agent_secops" {
  count              = var.enable_serenity_agent ? 1 : 0
  name               = "${var.name_prefix}-serenity-agent-secops"
  assume_role_policy = data.aws_iam_policy_document.agent_assume_role[0].json

  tags = merge(local.common_tags, {
    Role  = "serenity-agent-secops"
    Scope = "SCOPED_WRITE"
  })
}

data "aws_iam_policy_document" "agent_scoped_secops_policy" {
  count = var.enable_serenity_agent ? 1 : 0

  statement {
    sid    = "SecOpsCVETableReadWrite"
    effect = "Allow"
    actions = [
      "dynamodb:BatchGetItem",
      "dynamodb:DescribeTable",
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:Query",
      "dynamodb:Scan",
      "dynamodb:UpdateItem",
    ]
    resources = [
      aws_dynamodb_table.cves.arn,
      "${aws_dynamodb_table.cves.arn}/index/*",
    ]
  }
}

resource "aws_iam_role_policy" "serenity_agent_secops" {
  count  = var.enable_serenity_agent ? 1 : 0
  name   = "${var.name_prefix}-scoped-secops-cve-write"
  role   = aws_iam_role.serenity_agent_secops[0].id
  policy = data.aws_iam_policy_document.agent_scoped_secops_policy[0].json
}
