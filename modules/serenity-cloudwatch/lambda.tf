data "archive_file" "alarm_router" {
  count = local.enable_alarm_router ? 1 : 0

  type        = "zip"
  source_file = "${path.module}/lambda/alarm-router/index.py"
  output_path = "${path.module}/lambda/alarm-router.zip"
}

resource "aws_sqs_queue" "alarm_router_dlq" {
  count = local.enable_alarm_router ? 1 : 0

  name                      = "${var.name_prefix}-cw-alarm-router-dlq"
  message_retention_seconds = 1209600 # 14 days
  sqs_managed_sse_enabled   = true
  tags                      = local.common_tags
}

data "aws_iam_policy_document" "alarm_router_assume" {
  count = local.enable_alarm_router ? 1 : 0

  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "alarm_router" {
  count = local.enable_alarm_router ? 1 : 0

  name               = "${var.name_prefix}-cw-alarm-router"
  assume_role_policy = data.aws_iam_policy_document.alarm_router_assume[0].json
  tags               = local.common_tags
}

resource "aws_cloudwatch_log_group" "alarm_router" {
  count = local.enable_alarm_router ? 1 : 0

  name              = "/aws/lambda/${var.name_prefix}-cw-alarm-router"
  retention_in_days = 14
  tags              = local.common_tags
}

data "aws_iam_policy_document" "alarm_router" {
  count = local.enable_alarm_router ? 1 : 0

  statement {
    sid    = "CloudWatchLogsWrite"
    effect = "Allow"
    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents"
    ]
    resources = [
      "${aws_cloudwatch_log_group.alarm_router[0].arn}:*"
    ]
  }

  statement {
    sid    = "DeadLetterQueueSend"
    effect = "Allow"
    actions = [
      "sqs:SendMessage"
    ]
    resources = [
      aws_sqs_queue.alarm_router_dlq[0].arn
    ]
  }

  dynamic "statement" {
    for_each = local.enable_hub ? [1] : []
    content {
      sid    = "DynamoDBHubAlarmSync"
      effect = "Allow"
      actions = [
        "dynamodb:PutItem",
        "dynamodb:UpdateItem"
      ]
      resources = [
        "arn:aws:dynamodb:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:table/${var.serenity_ops_table_name}"
      ]
    }
  }

  dynamic "statement" {
    for_each = local.enable_slack ? [1] : []
    content {
      sid    = "SlackSecretRead"
      effect = "Allow"
      actions = [
        "secretsmanager:GetSecretValue"
      ]
      resources = [
        var.slack_secrets_arn
      ]
    }
  }
}

resource "aws_iam_role_policy" "alarm_router" {
  count = local.enable_alarm_router ? 1 : 0

  name   = "${var.name_prefix}-cw-alarm-router-policy"
  role   = aws_iam_role.alarm_router[0].id
  policy = data.aws_iam_policy_document.alarm_router[0].json
}

resource "aws_lambda_function" "alarm_router" {
  count = local.enable_alarm_router ? 1 : 0

  function_name    = "${var.name_prefix}-cw-alarm-router"
  description      = "Synchronizes CloudWatch alarm state changes with Serenity-Ops Hub and dispatches Slack alerts for RCA"
  role             = aws_iam_role.alarm_router[0].arn
  handler          = "index.handler"
  runtime          = "python3.12"
  architectures    = ["arm64"]
  timeout          = 30
  memory_size      = 128
  filename         = data.archive_file.alarm_router[0].output_path
  source_code_hash = data.archive_file.alarm_router[0].output_base64sha256

  dead_letter_config {
    target_arn = aws_sqs_queue.alarm_router_dlq[0].arn
  }

  environment {
    variables = {
      SERENITY_OPS_TABLE_NAME = var.serenity_ops_table_name
      HISTORY_RETENTION_DAYS  = tostring(var.history_retention_days)
      SLACK_CHANNEL           = var.slack_channel
      SECRETS_ARN             = local.enable_slack ? var.slack_secrets_arn : ""
      EXCLUDE_ALARM_PREFIXES  = join(",", var.exclude_alarm_name_prefixes)
    }
  }

  depends_on = [aws_cloudwatch_log_group.alarm_router]
  tags       = local.common_tags
}

resource "aws_sns_topic_subscription" "alarm_router" {
  count = local.enable_alarm_router ? 1 : 0

  topic_arn = local.effective_sns_arn
  protocol  = "lambda"
  endpoint  = aws_lambda_function.alarm_router[0].arn
}

resource "aws_lambda_permission" "sns_alarm_router" {
  count = local.enable_alarm_router ? 1 : 0

  statement_id  = "AllowExecutionFromSNS"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.alarm_router[0].function_name
  principal     = "sns.amazonaws.com"
  source_arn    = local.effective_sns_arn
}
