<p align="center">
  <a href="https://e-serenity.fr/">
    <img src="https://raw.githubusercontent.com/e-serenity/terraform-aws-serenity-ops/main/docs/assets/logo_e-serenity.png" alt="E-Serenity logo" width="80">
  </a>
</p>

<h1 align="center">Serenity-Ops</h1>

<p align="center">
  <strong>Modular, Self-Hosted CloudSecOps &amp; AIOps Platform for AWS, Deployed via Terraform.</strong>
</p>

[![CI](https://github.com/e-serenity/terraform-aws-serenity-ops/actions/workflows/ci.yml/badge.svg)](https://github.com/e-serenity/terraform-aws-serenity-ops/actions/workflows/ci.yml)
[![GitHub Repo](https://img.shields.io/badge/GitHub-e--serenity%2Fterraform--aws--serenity--ops-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/e-serenity/terraform-aws-serenity-ops)
[![Terraform Registry](https://img.shields.io/badge/Terraform_Registry-e--serenity%2Fserenity--ops%2Faws-7B42BC?style=flat-square&logo=terraform&logoColor=white)](https://registry.terraform.io/modules/e-serenity/serenity-ops/aws/latest)
[![Terraform](https://img.shields.io/badge/Terraform-%3E%3D_1.10-7B42BC?style=flat-square&logo=terraform&logoColor=white)](https://github.com/e-serenity/terraform-aws-serenity-ops)
[![Security](https://img.shields.io/badge/Security-Zero_Inbound_Ports_%7C_Human--in--the--Loop-10B981?style=flat-square)](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/SECURITY.md)
[![Live Demo](https://img.shields.io/badge/Live_Demo-e--serenity.fr-3B82F6?style=flat-square)](https://e-serenity.fr/serenity-ops/)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg?style=flat-square)](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/LICENSE)

**[🌐 Interactive Live Demo](https://e-serenity.fr/serenity-ops/) · [Usage](#usage) · [Examples](#examples) · [Architecture & Security](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/docs/architecture.md) · [Module Catalog & Deployment Guide](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/docs/deployment-guide.md) · [Documentation](#documentation--community)**

[The Problem](#the-problem) · [Why Serenity-Ops?](#why-serenity-ops) · [Core Features](#core-features)

`source = "e-serenity/serenity-ops/aws"` · `source = "e-serenity/serenity-ops/aws//modules/<module>"`

**💬 Slack Bot & Investigations**

![Serenity-Ops Slack Incident Investigation & Human-in-the-Loop Preview](https://raw.githubusercontent.com/e-serenity/terraform-aws-serenity-ops/main/docs/assets/slack-preview.png)

**🌐 Web Console & Live Hub (Full suite)**

![Serenity-Ops Web Console & AI Operations Center Preview](https://raw.githubusercontent.com/e-serenity/terraform-aws-serenity-ops/main/docs/assets/dashboard-preview.png)

> **Tip:**
> **Try the Interactive Live Demo:** Explore the full web console (toggle modules on the fly, test *AI-Optional* behavior, review *Human-in-the-Loop* approvals, inspect agent IAM boundaries, and switch between `EN / FR`) at **[https://e-serenity.fr/serenity-ops/](https://e-serenity.fr/serenity-ops/)**.

## The Problem

Operating production workloads on AWS often comes down to difficult trade-offs between incident speed, data privacy, and IAM safety:

- **Alert Fatigue.** When a CloudWatch alarm fires in Slack, engineers have to jump across CloudWatch Logs, CloudTrail, ECS, GitLab/GitHub, and Datadog to find which commit or resource caused the spike.
- **External SaaS Data Ingestion.** Third-party AIOps platforms require cross-account IAM roles and ship production logs outside your AWS boundary, often with unpredictable per-GB pricing.
- **Unbounded AI Permissions.** Giving an LLM broad write access to a production AWS account is unsafe without strict IAM tag boundaries and mandatory human validation.

## Why Serenity-Ops?

**Serenity-Ops** is a self-hosted suite of Terraform modules deployed inside your own AWS account. Your logs, metrics, and AI prompts (via **AWS Bedrock**) stay within your AWS account and Slack workspace.

| Capability | External AIOps SaaS | HolmesGPT (Open Source) | AWS CloudWatch Investigations | 🛡️ **Serenity-Ops** |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Target** | Multi-cloud SaaS | **Kubernetes / Helm-first** | AWS Console-native | **Terraform + AWS ECS / Serverless-first** |
| **Data Sovereignty** | Third-party cloud (Cross-Account IAM) | Self-hosted (BYO LLM API / Bedrock) | Your AWS account | **Your AWS Account** (AWS Bedrock + Slack) |
| **External Git & APM Context** | Vendor connectors | Broad plugin ecosystem (Prometheus, K8s...) | AWS-only (limited external Git/APM) | **Native GitLab, GitHub, Datadog, Grafana + Terraform `application_context` map** |
| **AI Write Model** | Risky broad IAM roles | Read-only by design (or RBAC / Git PRs) | Read-only + Runbook links | **Human-in-the-Loop (`Approve`/`Reject`) + `sts:AssumeRole` Tag Boundary (`ManagedBy=serenity-ops`)** |
| **Web Console & Modularity** | Monolithic SaaS UI | CLI / Slack / Robusta SaaS UI | AWS Console | **Self-Hosted CloudFront Web Console + Composable Modules** (`core`, `bot`, `cloudwatch`, `secops`, `ses`) |
| **Network Surface** | Public inbound webhooks | In-cluster / outbound | AWS internal | **Zero Inbound Ports** (Slack Socket Mode + CloudFront OAC + Edge IP Filter + Cognito/OIDC Auth) |
| **Infrastructure Cost** | Per-GB / per-seat SaaS billing | K8s cluster compute + LLM tokens | Included / usage-based | **Core Hub: $0/hr idle** · **Bot: ~$4/mo on existing ECS** (or ~$35–$40/mo with dedicated NAT/Endpoints) + Bedrock tokens |

### Core Features

- **Real-Time Alert Analysis (RCA) & AWS CIRT Evidence Discipline:** When an alert lands in Slack or EventBridge, `serenity-bot` correlates events across AWS services (`CloudWatch Alarms/Metrics/Logs`, `ECS`, `RDS`, `CloudTrail`, `DynamoDB`, `Lambda`, plus custom MCP servers) alongside your Terraform-enabled integrations (`GitHub`, `GitLab`, `Datadog`, `Grafana`) and your declarative `application_context` map to post a structured `RCAReport` in-thread. Missing telemetry, `AccessDeniedException` errors, and ruled-out benign commits are surfaced as explicit `negative_findings` (AWS CIRT pattern) so the bot abstains at `LOW` confidence instead of hallucinating ([offline eval results](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/modules/serenity-bot/bot/tests/llm/RESULTS.md)).
- **Web & Slack Chatbot:** Query your infrastructure, logs, and metrics in plain English from Slack or from the built-in Web Console (`Chat Serenity-Ops`).
- **Human-in-the-Loop Remediation:** The bot task role is scoped to a least-privilege AWS observability policy (`CloudWatch`, `Logs`, `ECS`, `RDS`, `CloudTrail`, `DynamoDB`/`Lambda` metadata — no `s3:GetObject` or `dynamodb:GetItem/Scan` on application tables, with optional opt-in via `bot_enable_aws_readonly_access`). Write actions never run silently: every proposed change generates a `PENDING` approval request (`Approve` / `Reject`) in both Slack and the Web Dashboard, and only assumes a tag-scoped sub-agent IAM role (`sts:AssumeRole` with `ManagedBy=serenity-ops`) upon human approval.
- **Composable & AI-Optional:** Deploy `serenity-ses` standalone to protect your SES sender reputation, deploy `serenity-bot` standalone connected to your Slack channels, or connect the full suite through the `serenity-ops-hub` table.
- **Serverless Web Console (Cognito / OIDC Authenticated):** Deployed to a private S3 bucket and ARM64 Live API Lambda (`/api/*`) behind CloudFront OAC, reading your `serenity-ops-hub` DynamoDB table with Edge IPv4/IPv6 filtering (`dashboard_allowed_ips`), built-in **AWS Cognito or BYO OIDC (OAuth 2.0 PKCE + RS256 JWT verification)**, optional group-based RBAC (`dashboard_oidc_allowed_groups`), and `EN / FR` support.

## Usage

```hcl
module "serenity_ops" {
  source  = "e-serenity/serenity-ops/aws"
  version = "~> 0.1"

  project_name = "serenity-ops"
  environment  = "prod"
  region       = "eu-west-3"

  # Composable module switches
  enable_core       = true  # DynamoDB Hub + CloudFront Web Console ($0/hr idle)
  enable_bot        = true  # Slack Socket Mode + AWS Bedrock RCA orchestrator
  enable_cloudwatch = true  # EventBridge alarm ingestion + Slack/Hub router + serenity-agent-cw
  enable_secops     = true  # Dedicated CVE DynamoDB table + autonomous serenity-agent-secops
  enable_ses        = false # AWS SES v2 reputation & bounce/complaint pipeline

  dashboard_allowed_ips = ["203.0.113.10/32"] # Fail-closed by default ([] returns 403)
  dashboard_auth_mode   = "cognito"           # Default ($0/mo Free Tier); or "oidc" / "none"
  # Pre-provision Cognito admin users (Cognito immediately emails a 7-day temporary password on apply):
  # dashboard_cognito_admin_emails = ["ops@example.com"]
  # dashboard_oidc_allowed_groups  = ["serenity-admins"]
  enable_github         = true

  # Credentials: created as a Secrets Manager placeholder by default (populate in AWS Console),
  # or pass an existing secret ARN so tokens never touch Terraform state:
  # bot_create_secrets      = false
  # bot_existing_secret_arn = "arn:aws:secretsmanager:eu-west-3:123456789012:secret:serenity-bot-prod"
}
```

Or deploy any module standalone via submodule syntax (`source = "e-serenity/serenity-ops/aws//modules/serenity-bot"`). See [`docs/deployment-guide.md`](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/docs/deployment-guide.md) for all patterns.

### Prerequisites

| Requirement | Details |
| :--- | :--- |
| **Terraform** | `>= 1.10` |
| **AWS credentials** | IAM permissions to provision VPC, ECS, IAM, DynamoDB, S3, CloudFront, Lambda, Cognito, and Secrets Manager resources. |
| **Amazon Bedrock access** | **Amazon Ergo** (`global.amazon.ergo-1.0`, primary) + **Anthropic Claude Sonnet** (`global.anthropic.claude-sonnet-5-5`, automatic Bedrock fallback) via Bedrock Converse API. *(First-time accounts using Anthropic Claude fallback may need to submit the one-time use-case form in the Bedrock console.)* |
| **Slack workspace** | Slack app configured with **Socket Mode** (`SLACK_BOT_TOKEN` & `SLACK_APP_TOKEN`). See [`docs/slack-app.md`](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/docs/slack-app.md). |

**Optional**

- **GitHub / GitLab / Datadog / Grafana tokens**: populate in AWS Secrets Manager when enabling the corresponding integrations (`enable_github`, `enable_gitlab`, ...).
- **LLM Primary & Fallback Routing (`llm_primary_model`, `llm_fallback_provider`, `llm_fallback_model`)**:
  - Defaults to **100% AWS Bedrock** via the unified **Converse API** (`ChatBedrockConverse`): **Amazon Ergo** (`global.amazon.ergo-1.0` — open-weights reasoning model, 1M context, $1/$3 per 1M tokens) as primary, with automatic fallback to **Anthropic Claude Sonnet** (`global.anthropic.claude-sonnet-5-5`, `llm_fallback_provider = "bedrock"`), so prompts stay strictly inside AWS by default.
  - For regional data residency, override `llm_primary_model` / `llm_fallback_model` (or `CLAUDE_MODEL` in Secrets Manager):
    - **US geo:** `us.amazon.ergo-1.0` (primary) + `us.anthropic.claude-sonnet-5-5` (fallback) *(keeps data within US/Canada regions)*
    - **EU geo:** `eu.anthropic.claude-sonnet-5-5` with `llm_fallback_provider = "none"` *(keeps data strictly within EU regions)*
  - You can also disable fallback (`llm_fallback_provider = "none"`) or point it to an external provider (e.g., `llm_fallback_provider = "openai"` with `llm_fallback_model = "global.openai.gpt-6.1-sol"`, or `llm_fallback_provider = "gemini"` with `GEMINI_APIKEY`). ⚠️ *Note: enabling an external provider fallback sends prompts outside your AWS account.*

## Examples

Runnable reference configurations are included under [`examples/`](https://github.com/e-serenity/terraform-aws-serenity-ops/tree/main/examples):

- **[`examples/bot`](https://github.com/e-serenity/terraform-aws-serenity-ops/tree/main/examples/bot)** — Standalone `serenity-bot` deployment (Slack Socket Mode + AWS Bedrock RCA + self-contained VPC/ECS).
- **[`examples/full`](https://github.com/e-serenity/terraform-aws-serenity-ops/tree/main/examples/full)** — Complete suite via the root module (`serenity-core` Hub & CloudFront Web Console + `serenity-bot` + `serenity-cloudwatch` + `serenity-secops` + `serenity-ses`).

```bash
cd examples/full
terraform init
terraform apply
```

After `terraform apply`:
1. **Web Console Sign-In (`dashboard_auth_mode = "cognito"` by default):** Self-signup is disabled for security (`allow_admin_create_user_only = true`), and `dashboard_allowed_ips` is fail-closed (`[]` returns `403 Forbidden`). If you configure `dashboard_cognito_admin_emails`, **AWS Cognito automatically sends an invitation email with a 7-day temporary password** during `terraform apply`. If left empty, create your first operator in the Cognito User Pool (`dashboard_cognito_user_pool_id` output) via the AWS Console or CLI before opening `dashboard_url`. See [`modules/serenity-core/README.md`](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/modules/serenity-core/README.md) for Cognito & BYO OIDC setup details.
2. **Slack Bot Credentials:** Populate your Slack tokens (`SLACK_BOT_TOKEN`, `SLACK_APP_TOKEN`) in the created AWS Secrets Manager secret (`bot_secrets_manager_secret_arn` output) — or pass `bot_create_secrets = false` with `bot_existing_secret_arn` — and follow **[`docs/slack-app.md`](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/docs/slack-app.md)** to invite the bot to your alert channels.

## Documentation & Community

- **[Architecture, Security & Cost Design (`docs/architecture.md`)](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/docs/architecture.md):** Global architecture diagram, repository structure, IAM 3-layer security model, network/FinOps modes, and LLM Bedrock/Fallback strategy.
- **[Modular Ecosystem & Deployment Guide (`docs/deployment-guide.md`)](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/docs/deployment-guide.md):** Module catalog (Standalone vs Hub-Coupled) and copy-paste Terraform patterns (Full Suite, Standalone Bot, Standalone SES).
- **[`modules/serenity-core` Documentation](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/modules/serenity-core/README.md):** Serverless Core Hub (DynamoDB Hub, CloudFront OAC Web Console, Edge IP Filter, Cognito/OIDC Authentication & Live API Lambda).
- **[`modules/serenity-bot` Documentation](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/modules/serenity-bot/README.md):** AI Orchestrator setup, Bedrock IAM permissions, and opt-in connectors.
- **[`modules/serenity-cloudwatch` Documentation](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/modules/serenity-cloudwatch/README.md):** EventBridge CloudWatch alarm ingestion, Slack/Hub routing Lambda, declarative alarms, and `serenity-agent-cw`.
- **[`modules/serenity-secops` Documentation](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/modules/serenity-secops/README.md):** Dedicated CVE DynamoDB table, autonomous `serenity-agent-secops` vulnerability verification, and per-service/history dashboard.
- **[`modules/serenity-ses` Documentation](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/modules/serenity-ses/README.md):** AWS SES v2 Dedicated IP Pool, Bounce/Complaint stream, and `serenity-agent-ses`.
- **[Slack App Manifest & Setup (`docs/slack-app.md`)](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/docs/slack-app.md):** Ready-to-paste Slack Socket Mode YAML manifest and required OAuth scopes.
- **[Security Policy & Threat Model (`SECURITY.md`)](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/SECURITY.md):** Defense-in-depth architecture and vulnerability disclosure.
- **[Contributing Guide (`CONTRIBUTING.md`)](https://github.com/e-serenity/terraform-aws-serenity-ops/blob/main/CONTRIBUTING.md):** Local frontend simulator, Python tests, and Terraform standards.

<!-- BEGIN_TF_DOCS -->
## Requirements

| Name | Version |
|------|---------|
| <a name="requirement_terraform"></a> [terraform](#requirement\_terraform) | >= 1.10.0 |
| <a name="requirement_archive"></a> [archive](#requirement\_archive) | >= 2.4.0 |
| <a name="requirement_aws"></a> [aws](#requirement\_aws) | >= 6.0.0 |
| <a name="requirement_random"></a> [random](#requirement\_random) | >= 3.5.0 |

## Providers

| Name | Version |
|------|---------|
| <a name="provider_archive"></a> [archive](#provider\_archive) | >= 2.4.0 |
| <a name="provider_aws"></a> [aws](#provider\_aws) | >= 6.0.0 |
| <a name="provider_random"></a> [random](#provider\_random) | >= 3.5.0 |

## Modules

| Name | Source | Version |
|------|--------|---------|
| <a name="module_serenity_bot"></a> [serenity_bot](#module\_serenity_bot) | ./modules/serenity-bot | n/a |
| <a name="module_serenity_cloudwatch"></a> [serenity_cloudwatch](#module\_serenity_cloudwatch) | ./modules/serenity-cloudwatch | n/a |
| <a name="module_serenity_core"></a> [serenity_core](#module\_serenity_core) | ./modules/serenity-core | n/a |
| <a name="module_serenity_secops"></a> [serenity_secops](#module\_serenity_secops) | ./modules/serenity-secops | n/a |
| <a name="module_serenity_ses"></a> [serenity_ses](#module\_serenity_ses) | ./modules/serenity-ses | n/a |

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_application_context"></a> [application_context](#input\_application_context) | Custom business and technical context about your workloads (services, tech stacks, repositories, log groups, criticality, runbooks). Injected into the AI prompt to ground RCA and investigations. | `object({...})` | `{}` | no |
| <a name="input_availability_zones"></a> [availability_zones](#input\_availability_zones) | List of Availability Zones. Defaults to <region>a, <region>b, <region>c when empty. | `list(string)` | `[]` | no |
| <a name="input_bot_additional_task_iam_policies"></a> [bot_additional_task_iam_policies](#input\_bot_additional_task_iam_policies) | Optional map of additional IAM policy ARNs (e.g., { CustomMCPRead = "arn:aws:iam::..." }) to attach to the Serenity-Bot ECS task role | `map(string)` | `{}` | no |
| <a name="input_bot_application"></a> [bot_application](#input\_bot_application) | Application and ECS service name for Serenity-Bot | `string` | `"serenity-bot"` | no |
| <a name="input_bot_cpu"></a> [bot_cpu](#input\_bot_cpu) | CPU units allocated to the Serenity-Bot ECS task (e.g., 1024 = 1 vCPU) | `number` | `1024` | no |
| <a name="input_bot_create_ecr_repository"></a> [bot_create_ecr_repository](#input\_bot_create_ecr_repository) | When true, provisions a private AWS ECR repository and configures ECS to pull '<ecr_repository_url>:<bot_ecr_image_tag>' instead of bot_image | `bool` | `false` | no |
| <a name="input_bot_create_secrets"></a> [bot_create_secrets](#input\_bot_create_secrets) | When true, provisions an AWS Secrets Manager secret for Serenity-Bot credentials. Set to false and pass 'bot_existing_secret_arn' to bring your own secret without storing tokens in Terraform state. | `bool` | `true` | no |
| <a name="input_bot_ecr_force_delete"></a> [bot_ecr_force_delete](#input\_bot_ecr_force_delete) | Whether to allow deleting the private ECR repository even when it contains images (defaults to false for production safety) | `bool` | `false` | no |
| <a name="input_bot_ecr_image_tag"></a> [bot_ecr_image_tag](#input\_bot_ecr_image_tag) | Image tag pulled from the private ECR repository when bot_create_ecr_repository = true (defaults to var.environment when empty) | `string` | `""` | no |
| <a name="input_bot_ecr_image_tag_mutability"></a> [bot_ecr_image_tag_mutability](#input\_bot_ecr_image_tag_mutability) | Tag mutability setting for the private ECR repository ('IMMUTABLE' or 'MUTABLE'). Defaults to 'IMMUTABLE' to prevent image tag tampering. | `string` | `"IMMUTABLE"` | no |
| <a name="input_bot_enable_aws_readonly_access"></a> [bot_enable_aws_readonly_access](#input\_bot_enable_aws_readonly_access) | Opt-in: Attach the broad AWS managed ReadOnlyAccess policy to the Serenity-Bot task role in addition to the default least-privilege observability policy | `bool` | `false` | no |
| <a name="input_bot_enable_execute_command"></a> [bot_enable_execute_command](#input\_bot_enable_execute_command) | Whether to enable Amazon ECS Exec on the Serenity-Bot task (defaults to false for least-privilege container hardening) | `bool` | `false` | no |
| <a name="input_bot_existing_secret_arn"></a> [bot_existing_secret_arn](#input\_bot_existing_secret_arn) | ARN of an existing AWS Secrets Manager secret containing Serenity-Bot credentials (required when bot_create_secrets = false and enable_bot = true) | `string` | `""` | no |
| <a name="input_bot_image"></a> [bot_image](#input\_bot_image) | Container image URI used when bot_create_ecr_repository = false. Defaults to the pinned SemVer GHCR release image (:0.1.5). | `string` | `"ghcr.io/e-serenity/serenity-bot:0.1.5"` | no |
| <a name="input_bot_initial_secrets"></a> [bot_initial_secrets](#input\_bot_initial_secrets) | Optional initial secrets map to seed into AWS Secrets Manager when bot_create_secrets = true (merged over defaults). Prefer populating secrets directly in AWS Secrets Manager or passing 'bot_existing_secret_arn' in production to avoid storing tokens in Terraform state. | `map(string)` | `{}` | no |
| <a name="input_bot_memory"></a> [bot_memory](#input\_bot_memory) | Memory in MiB allocated to the Serenity-Bot ECS task (e.g., 1024 = 1 GiB) | `number` | `1024` | no |
| <a name="input_bot_readonly_root_filesystem"></a> [bot_readonly_root_filesystem](#input\_bot_readonly_root_filesystem) | Whether to mount the container root filesystem as read-only (defaults to true with a /tmp tmpfs mount) | `bool` | `true` | no |
| <a name="input_bot_region_backup"></a> [bot_region_backup](#input\_bot_region_backup) | Optional replica region for Serenity-Bot AWS Secrets Manager secret | `string` | `""` | no |
| <a name="input_capacity_provider_name"></a> [capacity_provider_name](#input\_capacity_provider_name) | Name of the ECS Managed Instances capacity provider (required when cluster_arn is provided) | `string` | `""` | no |
| <a name="input_cluster_arn"></a> [cluster_arn](#input\_cluster_arn) | Optional ARN of an existing ECS cluster for Serenity-Bot. Leave empty ('') to automatically provision a dedicated ECS cluster and VPC. | `string` | `""` | no |
| <a name="input_create"></a> [create](#input\_create) | Controls whether resources should be created (affects nearly all resources) | `bool` | `true` | no |
| <a name="input_create_vpc"></a> [create_vpc](#input\_create_vpc) | When true (and cluster_arn is empty), creates a dedicated VPC, subnets, NAT Gateway(s), and VPC endpoints for Serenity-Bot | `bool` | `true` | no |
| <a name="input_cw_alarm_name_prefixes"></a> [cw_alarm_name_prefixes](#input\_cw_alarm_name_prefixes) | Optional list of CloudWatch alarm name prefixes captured by EventBridge (empty captures all alarms in the region) | `list(string)` | `[]` | no |
| <a name="input_cw_create_sns_topic"></a> [cw_create_sns_topic](#input\_cw_create_sns_topic) | Whether to create a dedicated SNS topic receiving CloudWatch alarm notifications when enable_cloudwatch = true | `bool` | `true` | no |
| <a name="input_cw_enable_agent"></a> [cw_enable_agent](#input\_cw_enable_agent) | Whether to provision the tag-scoped IAM role serenity-agent-cw when enable_cloudwatch = true | `bool` | `true` | no |
| <a name="input_cw_enable_eventbridge_ingestion"></a> [cw_enable_eventbridge_ingestion](#input\_cw_enable_eventbridge_ingestion) | Whether to provision an EventBridge rule capturing CloudWatch Alarm State Change events across the region when enable_cloudwatch = true | `bool` | `true` | no |
| <a name="input_cw_eventbridge_alarm_states"></a> [cw_eventbridge_alarm_states](#input\_cw_eventbridge_alarm_states) | List of CloudWatch alarm target states captured by EventBridge when enable_cloudwatch = true | `list(string)` | `["ALARM", "OK"]` | no |
| <a name="input_cw_exclude_alarm_name_prefixes"></a> [cw_exclude_alarm_name_prefixes](#input\_cw_exclude_alarm_name_prefixes) | Optional list of CloudWatch alarm name prefixes excluded from Slack forwarding while still synchronizing state to DynamoDB Hub | `list(string)` | `[]` | no |
| <a name="input_cw_existing_sns_topic_arn"></a> [cw_existing_sns_topic_arn](#input\_cw_existing_sns_topic_arn) | Optional ARN of an existing SNS topic to use when cw_create_sns_topic = false | `string` | `""` | no |
| <a name="input_cw_metric_alarms"></a> [cw_metric_alarms](#input\_cw_metric_alarms) | Optional map of declarative CloudWatch metric alarms provisioned by Terraform and tagged ManagedBy=serenity-ops when enable_cloudwatch = true | `map(object({...}))` | `{}` | no |
| <a name="input_cw_name_prefix"></a> [cw_name_prefix](#input\_cw_name_prefix) | Prefix applied to all created Serenity-CloudWatch EventBridge, SNS, SQS, Lambda, and IAM resources (defaults to <project_name>-<environment>) | `string` | `""` | no |
| <a name="input_cw_slack_channel"></a> [cw_slack_channel](#input\_cw_slack_channel) | Optional Slack channel ID or name (e.g., '#ops-alerts') where CloudWatch alarm transitions are forwarded for automated Serenity-Bot RCA | `string` | `""` | no |
| <a name="input_cw_slack_secrets_arn"></a> [cw_slack_secrets_arn](#input\_cw_slack_secrets_arn) | Optional AWS Secrets Manager secret ARN containing SLACK_BOT_TOKEN for CloudWatch alarm notifications (automatically reuses Serenity-Bot's secret ARN when empty and enable_bot = true) | `string` | `""` | no |
| <a name="input_dashboard_additional_callback_urls"></a> [dashboard_additional_callback_urls](#input\_dashboard_additional_callback_urls) | Optional extra OAuth2 callback/logout URLs registered on the Cognito SPA client (e.g., custom domain https://ops.example.com or http://localhost:5173 for local testing) | `list(string)` | `[]` | no |
| <a name="input_dashboard_allowed_ips"></a> [dashboard_allowed_ips](#input\_dashboard_allowed_ips) | Allowed IPv4 or IPv6 addresses/CIDRs for the Web Dashboard via CloudFront Function (fail-closed by default: empty [] blocks all public access; specify your VPN/office CIDRs or explicitly set ['0.0.0.0/0'] to open publicly) | `list(string)` | `[]` | no |
| <a name="input_dashboard_auth_mode"></a> [dashboard_auth_mode](#input\_dashboard_auth_mode) | Authentication mode for the Web Dashboard and Live API: 'cognito' (default, provisions an AWS Cognito User Pool with Hosted UI + PKCE + JWT verification at $0/mo Free Tier), 'oidc' (bring your own OIDC provider such as Okta, Entra ID, Google Workspace, Authentik, or Keycloak), or 'none' (rely solely on CloudFront Edge IP filtering) | `string` | `"cognito"` | no |
| <a name="input_dashboard_cognito_admin_emails"></a> [dashboard_cognito_admin_emails](#input\_dashboard_cognito_admin_emails) | Optional list of operator email addresses pre-provisioned in the Cognito User Pool and added to the 'serenity-admins' group (used when dashboard_auth_mode = 'cognito'). Note: AWS Cognito automatically sends an invitation email with a 7-day temporary password to each address during terraform apply. | `list(string)` | `[]` | no |
| <a name="input_dashboard_cognito_domain_prefix"></a> [dashboard_cognito_domain_prefix](#input\_dashboard_cognito_domain_prefix) | Optional globally unique prefix for the Cognito Hosted UI domain (used when dashboard_auth_mode = 'cognito'). Defaults to '<project_name>-<environment>-<account_hash>'. | `string` | `""` | no |
| <a name="input_dashboard_cognito_mfa_configuration"></a> [dashboard_cognito_mfa_configuration](#input\_dashboard_cognito_mfa_configuration) | MFA configuration for the Cognito User Pool ('OPTIONAL', 'ON', or 'OFF'). Software TOTP authenticator apps are enabled whenever set to 'OPTIONAL' or 'ON'. | `string` | `"OPTIONAL"` | no |
| <a name="input_dashboard_oidc_allowed_groups"></a> [dashboard_oidc_allowed_groups](#input\_dashboard_oidc_allowed_groups) | Optional list of group names (checked against JWT 'cognito:groups' or 'groups' claim) authorized to execute write actions (POST /api/chat, POST /api/actions/approve, POST /api/actions/reject). When empty, any authenticated user can perform actions. | `list(string)` | `[]` | no |
| <a name="input_dashboard_oidc_authorization_endpoint"></a> [dashboard_oidc_authorization_endpoint](#input\_dashboard_oidc_authorization_endpoint) | Optional override for the OIDC authorization endpoint (auto-discovered from '<issuer>/.well-known/openid-configuration' when empty) | `string` | `""` | no |
| <a name="input_dashboard_oidc_client_id"></a> [dashboard_oidc_client_id](#input\_dashboard_oidc_client_id) | OIDC public SPA Client ID (Authorization Code + PKCE, no client secret). Required when enable_core = true, enable_dashboard = true, and dashboard_auth_mode = 'oidc'. | `string` | `""` | no |
| <a name="input_dashboard_oidc_issuer_url"></a> [dashboard_oidc_issuer_url](#input\_dashboard_oidc_issuer_url) | OIDC Issuer URL (e.g., 'https://accounts.google.com' or 'https://login.microsoftonline.com/<tenant>/v2.0'). Required when enable_core = true, enable_dashboard = true, and dashboard_auth_mode = 'oidc'. | `string` | `""` | no |
| <a name="input_dashboard_oidc_logout_endpoint"></a> [dashboard_oidc_logout_endpoint](#input\_dashboard_oidc_logout_endpoint) | Optional override for the OIDC logout / end_session endpoint (auto-discovered from '<issuer>/.well-known/openid-configuration' when empty) | `string` | `""` | no |
| <a name="input_dashboard_oidc_scopes"></a> [dashboard_oidc_scopes](#input\_dashboard_oidc_scopes) | Space-separated OAuth2 scopes requested by the Web Dashboard during OIDC/Cognito sign-in | `string` | `"openid email profile"` | no |
| <a name="input_dashboard_oidc_token_endpoint"></a> [dashboard_oidc_token_endpoint](#input\_dashboard_oidc_token_endpoint) | Optional override for the OIDC token endpoint (auto-discovered from '<issuer>/.well-known/openid-configuration' when empty) | `string` | `""` | no |
| <a name="input_dashboard_price_class"></a> [dashboard_price_class](#input\_dashboard_price_class) | CloudFront price class for the Web Dashboard (PriceClass_100, PriceClass_200, PriceClass_All) | `string` | `"PriceClass_100"` | no |
| <a name="input_dashboard_s3_force_destroy"></a> [dashboard_s3_force_destroy](#input\_dashboard_s3_force_destroy) | Whether to allow force-destroying the S3 bucket hosting the Web Dashboard even when non-empty (defaults to false for production safety) | `bool` | `false` | no |
| <a name="input_dynamodb_enable_pitr"></a> [dynamodb_enable_pitr](#input\_dynamodb_enable_pitr) | Enable Point-in-Time Recovery (PITR) on the DynamoDB Hub table | `bool` | `false` | no |
| <a name="input_dynamodb_hub_table_name"></a> [dynamodb_hub_table_name](#input\_dynamodb_hub_table_name) | Custom DynamoDB Hub table name (defaults to <project_name>-<environment>-hub) | `string` | `""` | no |
| <a name="input_dynamodb_table_name"></a> [dynamodb_table_name](#input\_dynamodb_table_name) | Optional existing Serenity-Ops DynamoDB Hub table name when enable_core = false or enable_dynamodb_hub = false (leave empty '' for standalone mode) | `string` | `""` | no |
| <a name="input_ecs_allowed_instance_types"></a> [ecs_allowed_instance_types](#input\_ecs_allowed_instance_types) | Allowed EC2 instance types or families for ECS Managed Instances | `list(string)` | `["m8g.*", "m7g.*", "m6g.*", "m6a.*", "t4g.*"]` | no |
| <a name="input_ecs_burstable_performance"></a> [ecs_burstable_performance](#input\_ecs_burstable_performance) | Burstable instance policy (included, required, excluded) | `string` | `"included"` | no |
| <a name="input_ecs_cluster_name"></a> [ecs_cluster_name](#input\_ecs_cluster_name) | Custom ECS cluster name when created by Serenity-Bot (defaults to <bot_application>-<environment>-cluster-managed) | `string` | `""` | no |
| <a name="input_ecs_container_insights"></a> [ecs_container_insights](#input\_ecs_container_insights) | ECS Container Insights mode (enhanced, enabled, or disabled). Defaults to 'enabled' to avoid extra per-metric Enhanced Container Insights charges. | `string` | `"enabled"` | no |
| <a name="input_ecs_instance_min_memory_mib"></a> [ecs_instance_min_memory_mib](#input\_ecs_instance_min_memory_mib) | Minimum memory (in MiB) for ECS Managed Instances selection | `number` | `128` | no |
| <a name="input_ecs_instance_min_vcpu"></a> [ecs_instance_min_vcpu](#input\_ecs_instance_min_vcpu) | Minimum vCPU count for ECS Managed Instances selection | `number` | `1` | no |
| <a name="input_enable_bedrock_endpoint"></a> [enable_bedrock_endpoint](#input\_enable_bedrock_endpoint) | Enable AWS Bedrock Runtime Interface VPC Endpoint (~$7.20/mo per AZ, used when cluster_arn is empty). Disabled by default to minimize idle costs when NAT Gateway is enabled. | `bool` | `false` | no |
| <a name="input_enable_bot"></a> [enable_bot](#input\_enable_bot) | Enable the Serenity-Bot AI orchestrator (Slack Socket Mode + AWS Bedrock + MCP sub-agents) | `bool` | `true` | no |
| <a name="input_enable_cloudwatch"></a> [enable_cloudwatch](#input\_enable_cloudwatch) | Enable the Serenity-CloudWatch governance module (EventBridge alarm ingestion, SNS/Slack routing, DynamoDB Hub sync, declarative metric alarms, and tag-scoped serenity-agent-cw role) | `bool` | `false` | no |
| <a name="input_enable_core"></a> [enable_core](#input\_enable_core) | Enable the Serenity-Core serverless Hub (DynamoDB Single-Table Hub + CloudFront Web Console + Live API Lambda) | `bool` | `true` | no |
| <a name="input_enable_dashboard"></a> [enable_dashboard](#input\_enable_dashboard) | Enable Serenity-Ops Web Dashboard (Private S3 + CloudFront OAC + Live API Lambda) when enable_core = true | `bool` | `true` | no |
| <a name="input_enable_datadog"></a> [enable_datadog](#input\_enable_datadog) | Enable Datadog integration (Monitors, Logs, APM, Events) | `bool` | `false` | no |
| <a name="input_enable_dynamodb_hub"></a> [enable_dynamodb_hub](#input\_enable_dynamodb_hub) | Enable central DynamoDB Hub table (Single-Table Design for module discovery, state, and audit) when enable_core = true | `bool` | `true` | no |
| <a name="input_enable_github"></a> [enable_github](#input\_enable_github) | Enable GitHub integration (Pull Requests, Actions, Commits) | `bool` | `false` | no |
| <a name="input_enable_gitlab"></a> [enable_gitlab](#input\_enable_gitlab) | Enable GitLab integration (Commits, Merge Requests, CI/CD Pipelines, Code Search) | `bool` | `false` | no |
| <a name="input_enable_grafana"></a> [enable_grafana](#input\_enable_grafana) | Enable Grafana / Prometheus integration | `bool` | `false` | no |
| <a name="input_enable_nat_gateway"></a> [enable_nat_gateway](#input\_enable_nat_gateway) | Whether to provision NAT Gateway(s) for private subnets | `bool` | `true` | no |
| <a name="input_enable_pii_redaction"></a> [enable_pii_redaction](#input\_enable_pii_redaction) | Enable automatic scrubbing of secrets, API keys, and sensitive tokens across logs, prompts, and Slack outputs | `bool` | `true` | no |
| <a name="input_enable_platform_alarms"></a> [enable_platform_alarms](#input\_enable_platform_alarms) | When true, provisions a predefined suite of CloudWatch alarms to monitor the Serenity-Ops platform itself (ECS CPU/Memory, Bot Error Logs, and DynamoDB Hub errors) | `bool` | `false` | no |
| <a name="input_enable_s3_endpoint"></a> [enable_s3_endpoint](#input\_enable_s3_endpoint) | Enable S3 Gateway VPC Endpoint (free, used when cluster_arn is empty) | `bool` | `true` | no |
| <a name="input_enable_secops"></a> [enable_secops](#input\_enable_secops) | Enable the Serenity-SecOps CVE triage module (dedicated CVE DynamoDB table, autonomous serenity-agent-secops sub-agent role, and vulnerability dashboard) | `bool` | `false` | no |
| <a name="input_enable_ses"></a> [enable_ses](#input\_enable_ses) | Enable the Serenity-SES governance module (SES v2 Configuration Set, Bounce/Complaint processor, and scoped serenity-agent-ses role) | `bool` | `false` | no |
| <a name="input_environment"></a> [environment](#input\_environment) | Deployment environment name (e.g., dev, preprod, prod) | `string` | `"preprod"` | no |
| <a name="input_existing_private_route_table_ids"></a> [existing_private_route_table_ids](#input\_existing_private_route_table_ids) | Existing private route table IDs for the S3 Gateway VPC Endpoint (optional when create_vpc = false) | `list(string)` | `[]` | no |
| <a name="input_existing_vpc_id"></a> [existing_vpc_id](#input\_existing_vpc_id) | Existing VPC ID (required when cluster_arn is empty and create_vpc = false) | `string` | `""` | no |
| <a name="input_gitlab_allowed_namespace"></a> [gitlab_allowed_namespace](#input\_gitlab_allowed_namespace) | Optional allowed GitLab group/namespace prefix (e.g., 'my-org/') | `string` | `""` | no |
| <a name="input_history_retention_days"></a> [history_retention_days](#input\_history_retention_days) | Retention period in days for incident history, chat messages, and audit records via native DynamoDB TTL | `number` | `90` | no |
| <a name="input_llm_fallback_model"></a> [llm_fallback_model](#input\_llm_fallback_model) | Optional fallback LLM model ID (defaults to 'global.anthropic.claude-sonnet-5-5' on AWS Bedrock; can be set to regional profiles such as 'eu.anthropic.claude-sonnet-5-5', 'us.anthropic.claude-sonnet-5-5', or external models like 'global.openai.gpt-6.1-sol' / 'gemini-3.5-flash'). Ignored when llm_fallback_provider = 'none'. | `string` | `"global.anthropic.claude-sonnet-5-5"` | no |
| <a name="input_llm_fallback_provider"></a> [llm_fallback_provider](#input\_llm_fallback_provider) | Optional fallback LLM provider invoked automatically when the primary provider is throttled or unavailable ('bedrock', 'none', 'openai', 'gemini', or 'anthropic'). Defaults to 'bedrock' so both primary and fallback models stay strictly inside AWS Bedrock. | `string` | `"bedrock"` | no |
| <a name="input_llm_primary_model"></a> [llm_primary_model](#input\_llm_primary_model) | Optional override for the primary LLM model ID. When empty (''), defaults to the CLAUDE_MODEL secret in AWS Secrets Manager ('global.amazon.ergo-1.0' by default — open-weights reasoning model on Bedrock; can be set to regional inference profiles such as 'us.amazon.ergo-1.0' / 'us.anthropic.claude-sonnet-5-5' for US/Canada or 'eu.anthropic.claude-sonnet-5-5' for strict EU data residency). | `string` | `""` | no |
| <a name="input_llm_primary_provider"></a> [llm_primary_provider](#input\_llm_primary_provider) | Primary LLM provider for the orchestrator ('bedrock', 'gemini', 'anthropic', or 'openai') | `string` | `"bedrock"` | no |
| <a name="input_max_token_budget"></a> [max_token_budget](#input\_max_token_budget) | Maximum total token budget (input + output) per incident investigation before triggering a graceful circuit breaker | `number` | `32000` | no |
| <a name="input_max_tool_iterations"></a> [max_tool_iterations](#input\_max_tool_iterations) | Maximum number of LLM reasoning/tool steps per investigation session | `number` | `12` | no |
| <a name="input_platform_alarms_cpu_threshold"></a> [platform_alarms_cpu_threshold](#input\_platform_alarms_cpu_threshold) | CPU utilization threshold percentage triggering the Serenity-Bot ECS high CPU CloudWatch alarm | `number` | `85` | no |
| <a name="input_platform_alarms_error_log_threshold"></a> [platform_alarms_error_log_threshold](#input\_platform_alarms_error_log_threshold) | Number of ERROR/CRITICAL/Exception log events in 1 minute triggering the bot error log alarm | `number` | `5` | no |
| <a name="input_platform_alarms_memory_threshold"></a> [platform_alarms_memory_threshold](#input\_platform_alarms_memory_threshold) | Memory utilization threshold percentage triggering the Serenity-Bot ECS high Memory CloudWatch alarm | `number` | `85` | no |
| <a name="input_platform_alert_slack_channel"></a> [platform_alert_slack_channel](#input\_platform_alert_slack_channel) | Optional dedicated Slack channel name (e.g., '#cloudsecops') where platform CloudWatch alarms are forwarded and ingested for automated RCA | `string` | `""` | no |
| <a name="input_private_subnet_cidrs"></a> [private_subnet_cidrs](#input\_private_subnet_cidrs) | Private subnet CIDR blocks for ECS workloads (used when create_vpc = true and cluster_arn is empty) | `list(string)` | `["10.0.10.0/24", "10.0.11.0/24", "10.0.12.0/24"]` | no |
| <a name="input_project_name"></a> [project_name](#input\_project_name) | Project name and resource prefix (e.g., serenity-ops) | `string` | `"serenity-ops"` | no |
| <a name="input_public_subnet_cidrs"></a> [public_subnet_cidrs](#input\_public_subnet_cidrs) | Public subnet CIDR blocks (used when create_vpc = true and cluster_arn is empty) | `list(string)` | `["10.0.1.0/24", "10.0.2.0/24", "10.0.3.0/24"]` | no |
| <a name="input_region"></a> [region](#input\_region) | Target AWS region | `string` | `"eu-west-3"` | no |
| <a name="input_secops_cve_table_name"></a> [secops_cve_table_name](#input\_secops_cve_table_name) | Optional custom name for the dedicated Serenity-SecOps CVE DynamoDB table (defaults to '<secops_name_prefix>-secops-cves') | `string` | `""` | no |
| <a name="input_secops_deletion_protection_enabled"></a> [secops_deletion_protection_enabled](#input\_secops_deletion_protection_enabled) | Enable deletion protection on the dedicated Serenity-SecOps CVE DynamoDB table | `bool` | `false` | no |
| <a name="input_secops_enable_agent"></a> [secops_enable_agent](#input\_secops_enable_agent) | Whether to provision the scoped IAM role serenity-agent-secops when enable_secops = true | `bool` | `true` | no |
| <a name="input_secops_enable_osv_lookup"></a> [secops_enable_osv_lookup](#input\_secops_enable_osv_lookup) | Allow the serenity-agent-secops sub-agent inside Serenity-Bot to query the public read-only OSV.dev vulnerability API to verify CVEs and fixed versions (set to false in air-gapped VPCs) | `bool` | `true` | no |
| <a name="input_secops_enable_pitr"></a> [secops_enable_pitr](#input\_secops_enable_pitr) | Enable Point-in-Time Recovery (PITR) on the dedicated Serenity-SecOps CVE DynamoDB table | `bool` | `false` | no |
| <a name="input_secops_name_prefix"></a> [secops_name_prefix](#input\_secops_name_prefix) | Prefix applied to all created Serenity-SecOps DynamoDB and IAM resources (defaults to <project_name>-<environment>) | `string` | `""` | no |
| <a name="input_ses_enable_agent"></a> [ses_enable_agent](#input\_ses_enable_agent) | Whether to provision the scoped IAM role serenity-agent-ses when enable_ses = true | `bool` | `true` | no |
| <a name="input_ses_enable_dedicated_ip_pool"></a> [ses_enable_dedicated_ip_pool](#input\_ses_enable_dedicated_ip_pool) | Whether to provision an AWS SES v2 Managed Dedicated IP Pool when enable_ses = true (disabled by default to avoid monthly AWS dedicated IP charges; set to true when dedicated IPs are required) | `bool` | `false` | no |
| <a name="input_ses_name_prefix"></a> [ses_name_prefix](#input\_ses_name_prefix) | Prefix applied to all created AWS SES, SNS, SQS, and Lambda resources (defaults to <project_name>-<environment>) | `string` | `""` | no |
| <a name="input_single_nat_gateway"></a> [single_nat_gateway](#input\_single_nat_gateway) | When true (default for cost efficiency), provisions a single shared NAT Gateway across all AZs (~$32/mo instead of ~$96/mo). Set to false for multi-AZ NAT high availability. | `bool` | `true` | no |
| <a name="input_slack_allow_direct_messages"></a> [slack_allow_direct_messages](#input\_slack_allow_direct_messages) | Whether Serenity-Bot responds to 1-on-1 Direct Messages (IM). When slack_allowed_user_ids is set, only listed users can DM the bot. | `bool` | `true` | no |
| <a name="input_slack_allowed_channel_ids"></a> [slack_allowed_channel_ids](#input\_slack_allowed_channel_ids) | Optional list of allowed Slack channel IDs (e.g., ['C0123456789']) where Serenity-Bot is permitted to respond to mentions and alerts. When non-empty, messages in other channels are ignored. | `list(string)` | `[]` | no |
| <a name="input_slack_allowed_user_ids"></a> [slack_allowed_user_ids](#input\_slack_allowed_user_ids) | Optional list of allowed Slack user IDs (e.g., ['U0123456789']) permitted to interact with Serenity-Bot (DMs, mentions, and HITL approvals). When non-empty, unauthorized users are rejected. | `list(string)` | `[]` | no |
| <a name="input_subnet_ids"></a> [subnet_ids](#input\_subnet_ids) | Existing private subnet IDs for Serenity-Bot ECS tasks (required when cluster_arn is provided or when create_vpc = false) | `list(string)` | `[]` | no |
| <a name="input_tags"></a> [tags](#input\_tags) | Additional tags applied to all created resources | `map(string)` | `{}` | no |
| <a name="input_vpc_cidr"></a> [vpc_cidr](#input\_vpc_cidr) | CIDR block for the created VPC (used when create_vpc = true and cluster_arn is empty) | `string` | `"10.0.0.0/16"` | no |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_bot_ecr_repository_url"></a> [bot_ecr_repository_url](#output\_bot_ecr_repository_url) | URL of the AWS ECR repository for the bot container image (null when bot_create_ecr_repository = false) |
| <a name="output_bot_ecs_capacity_provider_name"></a> [bot_ecs_capacity_provider_name](#output\_bot_ecs_capacity_provider_name) | Effective Serenity-Bot ECS Managed Instances capacity provider name |
| <a name="output_bot_ecs_cluster_arn"></a> [bot_ecs_cluster_arn](#output\_bot_ecs_cluster_arn) | Effective Serenity-Bot ECS cluster ARN |
| <a name="output_bot_ecs_cluster_id"></a> [bot_ecs_cluster_id](#output\_bot_ecs_cluster_id) | ECS Managed Instances cluster ID (when created by Serenity-Bot) |
| <a name="output_bot_ecs_cluster_name"></a> [bot_ecs_cluster_name](#output\_bot_ecs_cluster_name) | ECS Managed Instances cluster name (when created by Serenity-Bot) |
| <a name="output_bot_platform_alarms_cloudwatch_alarm_arns"></a> [bot_platform_alarms_cloudwatch_alarm_arns](#output\_bot_platform_alarms_cloudwatch_alarm_arns) | List of ARNs of created CloudWatch alarms monitoring the Serenity-Ops platform |
| <a name="output_bot_platform_alarms_sns_topic_arn"></a> [bot_platform_alarms_sns_topic_arn](#output\_bot_platform_alarms_sns_topic_arn) | ARN of the SNS topic receiving platform self-monitoring CloudWatch alarms |
| <a name="output_bot_private_subnet_ids"></a> [bot_private_subnet_ids](#output\_bot_private_subnet_ids) | Private subnet IDs used by Serenity-Bot ECS tasks |
| <a name="output_bot_public_subnet_ids"></a> [bot_public_subnet_ids](#output\_bot_public_subnet_ids) | Created public subnet IDs for Serenity-Bot |
| <a name="output_bot_secrets_manager_secret_arn"></a> [bot_secrets_manager_secret_arn](#output\_bot_secrets_manager_secret_arn) | ARN of the AWS Secrets Manager secret storing bot credentials |
| <a name="output_bot_service_id"></a> [bot_service_id](#output\_bot_service_id) | ID of the deployed Serenity-Bot ECS service |
| <a name="output_bot_service_name"></a> [bot_service_name](#output\_bot_service_name) | Name of the deployed Serenity-Bot ECS service |
| <a name="output_bot_tasks_iam_role_arn"></a> [bot_tasks_iam_role_arn](#output\_bot_tasks_iam_role_arn) | ARN of the Serenity-Bot ECS task IAM role |
| <a name="output_bot_vpc_id"></a> [bot_vpc_id](#output\_bot_vpc_id) | VPC ID used by Serenity-Bot (null when enable_bot = false or using an external cluster_arn) |
| <a name="output_cw_agent_role_arn"></a> [cw_agent_role_arn](#output\_cw_agent_role_arn) | ARN of the tag-scoped IAM role serenity-agent-cw for AI orchestrator and Web Console delegation (when enable_cloudwatch = true) |
| <a name="output_cw_alarm_router_dlq_arn"></a> [cw_alarm_router_dlq_arn](#output\_cw_alarm_router_dlq_arn) | ARN of the Dead-Letter Queue (DLQ) for failed CloudWatch alarm routing invocations (when enable_cloudwatch = true) |
| <a name="output_cw_alarm_router_lambda_arn"></a> [cw_alarm_router_lambda_arn](#output\_cw_alarm_router_lambda_arn) | ARN of the serverless ARM64 Lambda synchronizing alarms to DynamoDB Hub and Slack (when enable_cloudwatch = true) |
| <a name="output_cw_custom_metric_alarm_arns"></a> [cw_custom_metric_alarm_arns](#output\_cw_custom_metric_alarm_arns) | Map of alarm names to ARNs for declarative CloudWatch metric alarms provisioned via cw_metric_alarms |
| <a name="output_cw_eventbridge_rule_arn"></a> [cw_eventbridge_rule_arn](#output\_cw_eventbridge_rule_arn) | ARN of the EventBridge rule capturing CloudWatch Alarm State Change events (when enable_cloudwatch = true) |
| <a name="output_cw_sns_topic_arn"></a> [cw_sns_topic_arn](#output\_cw_sns_topic_arn) | Effective ARN of the SNS topic receiving CloudWatch alarm events (when enable_cloudwatch = true) |
| <a name="output_dashboard_api_role_arn"></a> [dashboard_api_role_arn](#output\_dashboard_api_role_arn) | IAM Role ARN of the Web Dashboard Live API Lambda (null when enable_core = false or enable_dashboard = false) |
| <a name="output_dashboard_auth_mode"></a> [dashboard_auth_mode](#output\_dashboard_auth_mode) | Configured authentication mode for the Web Dashboard ('cognito', 'oidc', or 'none') |
| <a name="output_dashboard_cloudfront_id"></a> [dashboard_cloudfront_id](#output\_dashboard_cloudfront_id) | CloudFront Distribution ID for the Web Dashboard |
| <a name="output_dashboard_cognito_client_id"></a> [dashboard_cognito_client_id](#output\_dashboard_cognito_client_id) | AWS Cognito SPA App Client ID (PKCE, no client secret; null when dashboard_auth_mode != 'cognito') |
| <a name="output_dashboard_cognito_hosted_ui_url"></a> [dashboard_cognito_hosted_ui_url](#output\_dashboard_cognito_hosted_ui_url) | HTTPS base URL of the AWS Cognito Hosted UI domain (null when dashboard_auth_mode != 'cognito') |
| <a name="output_dashboard_cognito_user_pool_arn"></a> [dashboard_cognito_user_pool_arn](#output\_dashboard_cognito_user_pool_arn) | AWS Cognito User Pool ARN protecting the Web Dashboard (null when dashboard_auth_mode != 'cognito') |
| <a name="output_dashboard_cognito_user_pool_id"></a> [dashboard_cognito_user_pool_id](#output\_dashboard_cognito_user_pool_id) | AWS Cognito User Pool ID protecting the Web Dashboard (null when dashboard_auth_mode != 'cognito') |
| <a name="output_dashboard_s3_bucket_name"></a> [dashboard_s3_bucket_name](#output\_dashboard_s3_bucket_name) | Private S3 bucket name hosting the Web Dashboard |
| <a name="output_dashboard_url"></a> [dashboard_url](#output\_dashboard_url) | HTTPS URL of the Serenity-Ops Web Dashboard (CloudFront) |
| <a name="output_dynamodb_hub_table_arn"></a> [dynamodb_hub_table_arn](#output\_dynamodb_hub_table_arn) | Central DynamoDB Hub table ARN |
| <a name="output_dynamodb_hub_table_name"></a> [dynamodb_hub_table_name](#output\_dynamodb_hub_table_name) | Central DynamoDB Hub table name (null when enable_core = false or enable_dynamodb_hub = false) |
| <a name="output_secops_agent_role_arn"></a> [secops_agent_role_arn](#output\_secops_agent_role_arn) | ARN of the scoped IAM role serenity-agent-secops for autonomous CVE verification and Web Console reads (when enable_secops = true) |
| <a name="output_secops_cve_table_arn"></a> [secops_cve_table_arn](#output\_secops_cve_table_arn) | ARN of the dedicated DynamoDB table storing verified CVEs and daily history snapshots (when enable_secops = true) |
| <a name="output_secops_cve_table_name"></a> [secops_cve_table_name](#output\_secops_cve_table_name) | Name of the dedicated DynamoDB table storing verified CVEs and daily history snapshots (when enable_secops = true) |
| <a name="output_ses_agent_role_arn"></a> [ses_agent_role_arn](#output\_ses_agent_role_arn) | ARN of the scoped IAM role serenity-agent-ses for AI orchestrator delegation |
| <a name="output_ses_configuration_set"></a> [ses_configuration_set](#output\_ses_configuration_set) | Name of the SES v2 configuration set (when enable_ses = true) |
| <a name="output_ses_dedicated_pool_name"></a> [ses_dedicated_pool_name](#output\_ses_dedicated_pool_name) | Name of the SES managed dedicated IP pool (null when disabled) |
| <a name="output_ses_sns_topic_arn"></a> [ses_sns_topic_arn](#output\_ses_sns_topic_arn) | ARN of the SNS topic receiving SES sending reports |
| <a name="output_ses_sqs_dlq_arn"></a> [ses_sqs_dlq_arn](#output\_ses_sqs_dlq_arn) | ARN of the Dead-Letter Queue (DLQ) for failed SES sending reports |
| <a name="output_ses_sqs_queue_arn"></a> [ses_sqs_queue_arn](#output\_ses_sqs_queue_arn) | ARN of the SQS queue buffering SES sending reports |
<!-- END_TF_DOCS -->

---

*Built and maintained by **[e-serenity](https://e-serenity.fr)** · Self-Hosted CloudSecOps & AIOps for AWS*
