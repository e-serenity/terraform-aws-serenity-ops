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

resource "aws_iam_role" "serenity_agent_cw" {
  count              = var.enable_serenity_agent ? 1 : 0
  name               = "${var.name_prefix}-serenity-agent-cw"
  assume_role_policy = data.aws_iam_policy_document.agent_assume_role[0].json

  tags = merge(var.tags, {
    Role      = "serenity-agent-cw"
    Scope     = "SCOPED_WRITE"
    Module    = "serenity-cloudwatch"
    ManagedBy = "serenity-ops"
  })
}

data "aws_iam_policy_document" "agent_scoped_cw_policy" {
  count = var.enable_serenity_agent ? 1 : 0

  statement {
    sid    = "CloudWatchDescribeAlarmsRead"
    effect = "Allow"
    actions = [
      "cloudwatch:DescribeAlarms",
      "cloudwatch:DescribeAlarmsForMetric",
      "cloudwatch:DescribeAlarmHistory",
      "cloudwatch:ListTagsForResource"
    ]
    resources = ["*"]
  }

  statement {
    sid    = "CloudWatchPutAndTagManagedAlarms"
    effect = "Allow"
    actions = [
      "cloudwatch:PutMetricAlarm",
      "cloudwatch:TagResource"
    ]
    resources = [
      "arn:aws:cloudwatch:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:alarm:*"
    ]

    condition {
      test     = "StringEquals"
      variable = "aws:RequestTag/ManagedBy"
      values   = ["serenity-ops"]
    }
  }

  statement {
    sid    = "CloudWatchDeleteManagedAlarmsOnly"
    effect = "Allow"
    actions = [
      "cloudwatch:DeleteAlarms"
    ]
    resources = [
      "arn:aws:cloudwatch:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:alarm:*"
    ]

    condition {
      test     = "StringEquals"
      variable = "aws:ResourceTag/ManagedBy"
      values   = ["serenity-ops"]
    }
  }

  statement {
    sid    = "DenyOverwritingAlarmsManagedElsewhere"
    effect = "Deny"
    actions = [
      "cloudwatch:PutMetricAlarm"
    ]
    resources = [
      "arn:aws:cloudwatch:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:alarm:*"
    ]

    condition {
      test     = "Null"
      variable = "aws:ResourceTag/ManagedBy"
      values   = ["false"]
    }

    condition {
      test     = "StringNotEquals"
      variable = "aws:ResourceTag/ManagedBy"
      values   = ["serenity-ops"]
    }
  }
}

resource "aws_iam_role_policy" "serenity_agent_cw" {
  count  = var.enable_serenity_agent ? 1 : 0
  name   = "${var.name_prefix}-scoped-cw-write"
  role   = aws_iam_role.serenity_agent_cw[0].id
  policy = data.aws_iam_policy_document.agent_scoped_cw_policy[0].json
}
