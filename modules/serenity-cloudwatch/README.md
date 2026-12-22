# ⏰ Serenity-CloudWatch (`modules/serenity-cloudwatch`)

**Centralized AWS CloudWatch Alarm Ingestion (EventBridge -> SNS -> Hub / Slack), Declarative Metric Alarms & Tag-Scoped AI Sub-Agent Governance.**

[![Terraform Module](https://img.shields.io/badge/Terraform_Registry-e--serenity%2Fserenity--ops%2Faws%2F%2Fmodules%2Fserenity--cloudwatch-7B42BC?style=flat-square&logo=terraform&logoColor=white)](https://registry.terraform.io/modules/e-serenity/serenity-ops/aws/latest/submodules/serenity-cloudwatch)
[![AWS CloudWatch](https://img.shields.io/badge/AWS-CloudWatch_%7C_EventBridge_%7C_Lambda_ARM64-FF9900?style=flat-square&logo=amazon-web-services&logoColor=white)](https://aws.amazon.com/cloudwatch/)
[![AI-Optional](https://img.shields.io/badge/Architecture-Standalone_or_AI--Assisted-10B981?style=flat-square)](#deployment-modes)

`source = "e-serenity/serenity-ops/aws//modules/serenity-cloudwatch"`

## Why `serenity-cloudwatch`?

Managing CloudWatch alarms across dozens of services often creates two blind spots: alarms created out-of-band fail to notify Slack consistently, and giving an AI agent raw `cloudwatch:PutMetricAlarm` / `cloudwatch:DeleteAlarms` permissions risks overwriting or deleting critical Terraform-managed alarms.

**`serenity-cloudwatch`** deploys a zero-idle-cost ($0.00/hr) serverless CloudWatch governance layer that works standalone or coupled with **[Serenity-Ops](https://github.com/e-serenity/terraform-aws-serenity-ops)**:

- **Region-Wide EventBridge Alarm Ingestion (`enable_eventbridge_ingestion = true`):** Captures `CloudWatch Alarm State Change` events (`ALARM`, `OK`, or custom states) with optional `alarm_name_prefixes` filtering and routes them to a dedicated SNS topic without requiring manual `alarm_actions` wiring on every existing alarm.
- **Serverless Hub Sync & Slack RCA Router (`Python 3.12 ARM64 Lambda + SQS DLQ`):** Normalizes both EventBridge and native CloudWatch SNS notifications, synchronizes real-time alarm state (`MOD#serenity-cw` / `ALARM#<name>`) and TTL-bounded transition history to `serenity-ops-hub`, and forwards rich Block Kit alerts to Slack so `serenity-bot` automatically runs in-thread Root Cause Analysis.
- **Loop & Duplicate Prevention (`exclude_alarm_name_prefixes`):** Automatically excludes `serenity-bot` self-monitoring alarms from duplicate Slack delivery while keeping their state synchronized in DynamoDB Hub.
- **Declarative Metric Alarms (`metric_alarms`):** Optional Terraform map to provision standardized `ManagedBy=serenity-ops` metric alarms cleanly without duplicate SNS/EventBridge triggers.
- **Tag-Scoped Sub-Agent (`serenity-agent-cw`):** Provisions a least-privilege IAM role that can only be assumed after explicit Human-in-the-Loop approval in Slack or the Web Console.

## Deployment Modes

### Option 1: Coupled via Root Module (Recommended)

```hcl
module "serenity_ops" {
  source  = "e-serenity/serenity-ops/aws"
  version = "~> 0.1"

  project_name      = "serenity-ops"
  environment       = "prod"
  region            = "eu-west-3"
  enable_core       = true
  enable_bot        = true
  enable_cloudwatch = true

  cw_slack_channel = "#ops-alerts"
  cw_metric_alarms = {
    "prod-checkout-api-high-5xx" = {
      metric_name       = "5XXError"
      namespace         = "AWS/ApiGateway"
      threshold         = 5
      statistic         = "Sum"
      alarm_description = "High 5XX rate on Checkout API Gateway"
      dimensions = {
        ApiName = "prod-checkout-api"
      }
    }
  }
}
```

### Option 2: Direct Submodule Deployment

```hcl
module "cloudwatch" {
  source  = "e-serenity/serenity-ops/aws//modules/serenity-cloudwatch"
  version = "~> 0.1"

  name_prefix                  = "serenity-prod"
  environment                  = "prod"
  serenity_ops_table_name      = module.serenity_core.dynamodb_hub_table_name
  enable_serenity_agent        = true
  agent_trusted_principal_arns = [module.serenity_bot.tasks_iam_role_arn]
  slack_channel                = "#ops-alerts"
  slack_secrets_arn            = module.serenity_bot.secrets_manager_secret_arn
}
```

## Scoped Sub-Agent IAM Boundary (`serenity-agent-cw`)

When `enable_serenity_agent = true`, the module provisions `${var.name_prefix}-serenity-agent-cw` tagged `ManagedBy=serenity-ops`:
- **Read Scope:** `cloudwatch:DescribeAlarms`, `cloudwatch:DescribeAlarmsForMetric`, `cloudwatch:DescribeAlarmHistory`, and `cloudwatch:ListTagsForResource`.
- **ABAC Write Creation Scope:** `cloudwatch:PutMetricAlarm` and `cloudwatch:TagResource` restricted to `arn:aws:cloudwatch:<region>:<account_id>:alarm:*` **only** when `aws:RequestTag/ManagedBy = "serenity-ops"` is passed.
- **Explicit Overwrite Protection (`Effect = Deny`):** Explicitly denies `cloudwatch:PutMetricAlarm` on any existing alarm that carries a non-`serenity-ops` `ManagedBy` tag (e.g., `ManagedBy=terraform`).
- **ABAC Deletion Scope:** `cloudwatch:DeleteAlarms` strictly requires `aws:ResourceTag/ManagedBy = "serenity-ops"`.

<!-- BEGIN_TF_DOCS -->
## Requirements

| Name | Version |
|------|---------|
| <a name="requirement_terraform"></a> [terraform](#requirement\_terraform) | >= 1.10.0 |
| <a name="requirement_archive"></a> [archive](#requirement\_archive) | >= 2.4.0 |
| <a name="requirement_aws"></a> [aws](#requirement\_aws) | >= 6.0.0 |

## Providers

| Name | Version |
|------|---------|
| <a name="provider_archive"></a> [archive](#provider\_archive) | >= 2.4.0 |
| <a name="provider_aws"></a> [aws](#provider\_aws) | >= 6.0.0 |

## Modules

No modules.

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_agent_trusted_principal_arns"></a> [agent_trusted_principal_arns](#input\_agent_trusted_principal_arns) | Optional list of IAM Role ARNs allowed to assume the serenity-agent-cw role (e.g., Serenity-Bot ECS task role ARN and Web Console API Lambda role ARN). Defaults to the current AWS account root when empty. | `list(string)` | `[]` | no |
| <a name="input_alarm_name_prefixes"></a> [alarm_name_prefixes](#input\_alarm_name_prefixes) | Optional list of alarm name prefixes captured by the EventBridge rule. When empty, all CloudWatch alarm state changes in the region are captured. | `list(string)` | `[]` | no |
| <a name="input_create_sns_topic"></a> [create_sns_topic](#input\_create_sns_topic) | Whether to create a dedicated SNS topic receiving CloudWatch alarm notifications and EventBridge state changes | `bool` | `true` | no |
| <a name="input_enable_eventbridge_ingestion"></a> [enable_eventbridge_ingestion](#input\_enable_eventbridge_ingestion) | Whether to provision an Amazon EventBridge rule capturing CloudWatch Alarm State Change events across the region and routing them to the module SNS topic | `bool` | `true` | no |
| <a name="input_enable_serenity_agent"></a> [enable_serenity_agent](#input\_enable_serenity_agent) | Whether to provision the tag-scoped IAM role for serenity-agent-cw (assumed by Serenity-Bot or the Web Console only after explicit human approval) | `bool` | `true` | no |
| <a name="input_enable_slack_secrets"></a> [enable_slack_secrets](#input\_enable_slack_secrets) | Deterministic plan-time flag indicating whether slack_secrets_arn is provided (set automatically by the root module when coupled with Serenity-Bot) | `bool` | `true` | no |
| <a name="input_environment"></a> [environment](#input\_environment) | Deployment environment name (e.g., prod, preprod, dev) | `string` | `"prod"` | no |
| <a name="input_eventbridge_alarm_states"></a> [eventbridge_alarm_states](#input\_eventbridge_alarm_states) | List of CloudWatch alarm target states captured by the EventBridge ingestion rule | `list(string)` | `["ALARM", "OK"]` | no |
| <a name="input_exclude_alarm_name_prefixes"></a> [exclude_alarm_name_prefixes](#input\_exclude_alarm_name_prefixes) | Optional list of alarm name prefixes excluded from Slack forwarding (e.g., Serenity-Bot self-monitoring alarms already delivered by platform-alarms) while still synchronizing state to DynamoDB Hub | `list(string)` | `[]` | no |
| <a name="input_existing_sns_topic_arn"></a> [existing_sns_topic_arn](#input\_existing_sns_topic_arn) | Optional ARN of an existing SNS topic to use when create_sns_topic = false | `string` | `""` | no |
| <a name="input_history_retention_days"></a> [history_retention_days](#input\_history_retention_days) | Retention period in days for CloudWatch alarm transition events stored in DynamoDB Hub via native TTL | `number` | `90` | no |
| <a name="input_metric_alarms"></a> [metric_alarms](#input\_metric_alarms) | Optional map of declarative CloudWatch metric alarms provisioned by Terraform and tagged ManagedBy=serenity-ops | `map(object({...}))` | `{}` | no |
| <a name="input_name_prefix"></a> [name_prefix](#input\_name_prefix) | Prefix applied to all created CloudWatch, EventBridge, SNS, SQS, Lambda, and IAM resources | `string` | n/a | yes |
| <a name="input_serenity_ops_table_name"></a> [serenity_ops_table_name](#input\_serenity_ops_table_name) | Optional: Name of the central Serenity-Ops DynamoDB Hub table (e.g., serenity-ops-hub) to register this module and synchronize real-time alarm states | `string` | `""` | no |
| <a name="input_slack_channel"></a> [slack_channel](#input\_slack_channel) | Optional Slack channel ID or name (e.g., '#ops-alerts' or 'C0123456789') where CloudWatch alarm transitions are forwarded so Serenity-Bot can run automated thread RCA | `string` | `""` | no |
| <a name="input_slack_secrets_arn"></a> [slack_secrets_arn](#input\_slack_secrets_arn) | Optional ARN of the AWS Secrets Manager secret containing SLACK_BOT_TOKEN (can reuse Serenity-Bot's secret ARN) | `string` | `""` | no |
| <a name="input_tags"></a> [tags](#input\_tags) | Common tags applied to all created resources | `map(string)` | `{}` | no |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_agent_role_arn"></a> [agent_role_arn](#output\_agent_role_arn) | ARN of the tag-scoped IAM role serenity-agent-cw for AI orchestrator and Web Console delegation (null when enable_serenity_agent = false) |
| <a name="output_alarm_router_dlq_arn"></a> [alarm_router_dlq_arn](#output\_alarm_router_dlq_arn) | ARN of the Dead-Letter Queue (DLQ) for failed CloudWatch alarm routing invocations (null when router Lambda is disabled) |
| <a name="output_alarm_router_lambda_arn"></a> [alarm_router_lambda_arn](#output\_alarm_router_lambda_arn) | ARN of the serverless ARM64 Lambda synchronizing alarms to DynamoDB Hub and Slack (null when neither Hub nor Slack routing is active) |
| <a name="output_custom_metric_alarm_arns"></a> [custom_metric_alarm_arns](#output\_custom_metric_alarm_arns) | Map of alarm names to ARNs for declarative CloudWatch metric alarms provisioned via var.metric_alarms |
| <a name="output_eventbridge_rule_arn"></a> [eventbridge_rule_arn](#output\_eventbridge_rule_arn) | ARN of the EventBridge rule capturing CloudWatch Alarm State Change events (null when enable_eventbridge_ingestion = false) |
| <a name="output_sns_topic_arn"></a> [sns_topic_arn](#output\_sns_topic_arn) | Effective ARN of the SNS topic receiving CloudWatch alarm events (null when disabled) |
<!-- END_TF_DOCS -->
