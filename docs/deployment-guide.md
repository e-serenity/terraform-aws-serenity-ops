# 🧩 Modular Ecosystem & Terraform Deployment Guide

[← Back to Main README](../README.md)

---

## Table of Contents

- [Modular Ecosystem & Independent Deployment](#modular-ecosystem--independent-deployment)
- [Terraform Modules: Choose What You Need](#terraform-modules-choose-what-you-need)
  - [Option A: Deploy the Full Suite (`Core Hub + Bot + CloudWatch + SES + Live Web Console`)](#option-a-deploy-the-full-suite-via-root-module-core-hub--bot--cloudwatch--ses--live-web-console)
  - [Option B: Deploy `serenity-bot` Standalone (AI Reports on Slack Alerts)](#option-b-deploy-serenity-bot-standalone-ai-reports-on-slack-alerts)
  - [Option C: Deploy `serenity-ses` Standalone (SES v2 Protection, No AI)](#option-c-deploy-serenity-ses-standalone-ses-v2-protection-no-ai)
  - [Option D: Deploy `serenity-cloudwatch` Submodule (EventBridge Alarm Ingestion & `serenity-agent-cw`)](#option-d-deploy-serenity-cloudwatch-submodule-eventbridge-alarm-ingestion--serenity-agent-cw)
  - [Option E: Deploy `serenity-secops` Submodule (Autonomous CVE Triage & Dedicated DynamoDB Table)](#option-e-deploy-serenity-secops-submodule-autonomous-cve-triage--dedicated-dynamodb-table)

---

## Modular Ecosystem & Independent Deployment

The root module (`e-serenity/serenity-ops/aws`) composes the suite with `enable_core`, `enable_bot`, `enable_cloudwatch`, `enable_secops`, and `enable_ses` flags, and each submodule under `modules/` can also be deployed independently using Terraform Registry submodule syntax (`//modules/<name>`). When connected to `serenity-ops-hub`, modules register themselves in DynamoDB (`PK=SERENITY#MODULES`) and appear automatically in the Web Console:

| Terraform Module & Source Path | Role & Capabilities | Standalone Mode | Hub-Coupled Mode (`serenity-ops-hub`) |
| :--- | :--- | :---: | :---: |
| **[`modules/serenity-core`](../modules/serenity-core)**<br>`e-serenity/serenity-ops/aws//modules/serenity-core` | **Serverless Core Hub & Live Web Console ($0/hr idle)**: `serenity-ops-hub` DynamoDB table (native TTL), Private S3 + CloudFront OAC + Fail-Closed Edge IPv4/IPv6 Filter + AWS Cognito / BYO OIDC Auth (PKCE + JWT) + ARM64 Live API Lambda. | ✅ | ✅ *(Central Hub)* |
| **[`modules/serenity-bot`](../modules/serenity-bot)**<br>`e-serenity/serenity-ops/aws//modules/serenity-bot` | **AI Orchestrator (Bedrock & Slack)**: Real-time Alert RCA, Chatbot, opt-in integrations (`enable_gitlab`, `enable_datadog`...) and Human-in-the-Loop approval queue. Creates its own VPC, S3 Gateway Endpoint & ECS Managed Instances cluster by default, or deploys onto an existing `cluster_arn` without creating a VPC. | ✅ *(Slack-only, no DynamoDB needed)* | ✅ *(Syncs Web Console + unlocks AI across modules)* |
| **[`modules/serenity-cloudwatch`](../modules/serenity-cloudwatch)**<br>`e-serenity/serenity-ops/aws//modules/serenity-cloudwatch` | **AWS CloudWatch Governance ($0/hr idle)**: EventBridge region-wide alarm state ingestion, SNS + ARM64 router Lambda (Hub sync & Slack Block Kit dispatch + SQS DLQ), declarative `metric_alarms`, and ABAC tag-scoped `serenity-agent-cw` IAM role. | ✅ *(EventBridge/SNS/Slack routing)* | ✅ *(Hub state sync + AI alarm creation/deletion)* |
| **[`modules/serenity-secops`](../modules/serenity-secops)**<br>`e-serenity/serenity-ops/aws//modules/serenity-secops` | **SecOps CVE Triage & Tracking ($0/hr idle)**: Dedicated CVE DynamoDB table (`status-index`, `cve-id-index`, daily history snapshots) and scoped `serenity-agent-secops` IAM role for autonomous Slack CVE verification. | ✅ *(Dedicated CVE table)* | ✅ *(Hub discovery + AI CVE verification + Service/History Web Console)* |
| **[`modules/serenity-ses`](../modules/serenity-ses)**<br>`e-serenity/serenity-ops/aws//modules/serenity-ses` | **AWS SES v2 Governance**: Optional Managed Dedicated IP Pool (`false` by default), Configuration Set, ARM64 Bounce/Complaint processor Lambda (Node.js 26 + SQS/DLQ), and scoped `serenity-agent-ses` IAM role. | ✅ *(Pure SES protection)* | ✅ *(Hub telemetry + AI-assisted remediation)* |
| **`modules/serenity-finops`** *(Coming Soon)* | **Account-Wide FinOps Optimization**: Orphaned resource detection and automated rightsizing under human approval. | 🔜 | 🔜 |

Once `terraform apply` finishes on `serenity-core`, it outputs your live **`dashboard_url`** (`https://<id>.cloudfront.net`) and **`dashboard_cognito_user_pool_id`**, connected to your `serenity-ops-hub` DynamoDB table. Because `dashboard_allowed_ips` is fail-closed (`[]` blocks all access with `403`) and `dashboard_auth_mode` defaults to `"cognito"` with self-signup disabled, configure your VPN/office CIDR and operator accounts as shown below.

---

## Terraform Modules: Choose What You Need

Ready-to-run templates are also available under [`examples/full`](../examples/full) and [`examples/bot`](../examples/bot).

### Option A: Deploy the Full Suite via Root Module (`Core Hub + Bot + CloudWatch + SES + Live Web Console`)

```hcl
module "serenity_ops" {
  source  = "e-serenity/serenity-ops/aws"
  version = "~> 0.1"

  project_name                   = "serenity-ops"
  environment                    = "prod"
  region                         = "eu-west-3"
  dashboard_allowed_ips          = ["203.0.113.10/32"] # Your VPN / Office IPv4 or IPv6 CIDR (fail-closed if empty)
  dashboard_auth_mode            = "cognito"           # Default ($0/mo Free Tier); or "oidc" / "none"
  dashboard_cognito_admin_emails = ["ops@example.com"] # Cognito immediately sends a 7-day temporary password email on apply
  dashboard_oidc_allowed_groups  = ["serenity-admins"] # Restricts chat & HITL approvals to this group

  enable_core       = true
  enable_bot        = true
  enable_cloudwatch = true
  enable_secops     = true
  enable_ses        = true

  cw_slack_channel         = "#ops-alerts"
  history_retention_days   = 90
  enable_datadog           = true
  enable_gitlab            = true
  gitlab_allowed_namespace = "my-org/"
}
```

> [!NOTE]
> **Cognito First Sign-In & Invitation Emails:** When `dashboard_auth_mode = "cognito"` (default), self-signup is disabled (`allow_admin_create_user_only = true`). Each address in `dashboard_cognito_admin_emails` receives an automated AWS Cognito email with a **7-day temporary password** during `terraform apply` and is added to the `serenity-admins` group. If you leave `dashboard_cognito_admin_emails = []`, create your first user in the Cognito User Pool (`dashboard_cognito_user_pool_id`) via the AWS Console or CLI. See [`modules/serenity-core/README.md`](../modules/serenity-core/README.md) for BYO OIDC (Okta, Entra ID, Google Workspace, Authentik, Keycloak) setup.

### Option B: Deploy `serenity-bot` Standalone (AI Reports on Slack Alerts)

Already have an ECS cluster in your VPC? Pass `cluster_arn`, `capacity_provider_name`, and `subnet_ids`. `serenity-bot` deploys directly onto your existing cluster without creating a VPC, NAT Gateway, or VPC Endpoints (or leave `cluster_arn` empty to let `serenity-bot` provision its own VPC and ECS cluster automatically, as shown in [`examples/bot`](../examples/bot)):

```hcl
module "serenity_bot_existing_ecs" {
  source  = "e-serenity/serenity-ops/aws//modules/serenity-bot"
  version = "~> 0.1"

  application            = "serenity-bot"
  environment            = "prod"
  region                 = "eu-west-3"
  cluster_arn            = var.existing_ecs_cluster_arn
  capacity_provider_name = var.existing_capacity_provider
  subnet_ids             = var.existing_private_subnet_ids

  # Optional: couple to serenity-core Hub or leave empty ("") for Slack-only mode
  dynamodb_table_name = ""
  enable_gitlab       = true
}
```

### Option C: Deploy `serenity-ses` Standalone (SES v2 Protection, No AI)

```hcl
module "serenity_ses_standalone" {
  source  = "e-serenity/serenity-ops/aws//modules/serenity-ses"
  version = "~> 0.1"

  name_prefix           = "my-app-prod"
  environment           = "prod"
  enable_serenity_agent = false # SES v2 Bounce/Complaint tracking (set enable_dedicated_ip_pool = true for Managed Dedicated IPs)
}
```

### Option D: Deploy `serenity-cloudwatch` Submodule (EventBridge Alarm Ingestion & `serenity-agent-cw`)

```hcl
module "serenity_cloudwatch" {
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

### Option E: Deploy `serenity-secops` Submodule (Autonomous CVE Triage & Dedicated DynamoDB Table)

```hcl
module "serenity_secops" {
  source  = "e-serenity/serenity-ops/aws//modules/serenity-secops"
  version = "~> 0.1"

  name_prefix             = "serenity-prod"
  environment             = "prod"
  serenity_ops_table_name = module.serenity_core.dynamodb_hub_table_name
  enable_serenity_agent   = true
  agent_trusted_principal_arns = [
    module.serenity_bot.tasks_iam_role_arn,
    module.serenity_core.dashboard_api_role_arn,
  ]
}
```
