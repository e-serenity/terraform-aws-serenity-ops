# 🏗️ Architecture, Security & Cost Design

[← Back to Main README](../README.md)

---

## Table of Contents

- [Architecture & How It Works](#architecture--how-it-works)
- [Repository Structure](#repository-structure)
- [Security & IAM Governance](#security--iam-governance)
- [Network & Cost Architecture](#network--cost-architecture)
- [LLM Models: AWS Bedrock & Resilient Fallback](#llm-models-aws-bedrock--resilient-fallback)

---

## Architecture & How It Works

```mermaid
flowchart TB
    subgraph ClientAWS["☁️ Customer AWS Account (Deployed via Terraform)"]
        direction TB

        subgraph Edge["🌐 Web Console & Edge Access ($0/mo Fixed Cost)"]
            CF["CloudFront OAC + Edge IPv4/IPv6 Filter\n(React Dashboard EN/FR · PKCE Login)"]
            S3["Private S3 Bucket\n(Static Assets + /_internal/auth-config.json)"]
            COGNITO["AWS Cognito User Pool / BYO OIDC\n(OAuth 2.0 PKCE + TOTP MFA · $0 Free Tier)"]
            API_LAMBDA["ARM64 Live API Lambda\n(/api/auth/config · /api/state · /api/chat\n/api/actions/approve|reject · RS256 JWT)"]
            CF --> S3
            CF -- "/api/* + Secret Header + Bearer JWT" --> API_LAMBDA
            CF -. "OAuth 2.0 PKCE Sign-In" .-> COGNITO
            API_LAMBDA -. "JWKS Verification" .-> COGNITO
        end

        subgraph Core["🏛️ serenity-ops Core Hub"]
            DDB[("DynamoDB Hub\nserenity-ops-hub\n(Auto-Discovery, State, Audit & Native TTL)")]
            API_LAMBDA <--> DDB
        end

        subgraph AI["🤖 serenity-bot Orchestrator (ECS ARM64 - Private Subnet)"]
            BOT["Serenity Bot\n• Mode 1: Autonomous Global Read (RCA & Chat)\n• Mode 2: Write on Human Approval"]
            BEDROCK["AWS Bedrock\n(Amazon Ergo + Claude Sonnet / Converse API)\nvia NAT or Optional Private VPC Endpoint"]
            BOT <--> BEDROCK
        end

        subgraph CW["⏰ serenity-cloudwatch ($0/hr Idle)"]
            EB["EventBridge Rule\n(CloudWatch Alarm State Change)"]
            CW_SNS["SNS Topic + SQS DLQ"]
            CW_ROUTER["ARM64 Alarm Router Lambda\n(Hub State Sync & Slack Dispatch)"]
            EB --> CW_SNS --> CW_ROUTER
        end

        subgraph Agents["🔐 Scoped Domain Sub-Agents (IAM Roles)"]
            CW_AGENT["serenity-agent-cw\n(List, create & delete alarms\nTag: ManagedBy=serenity-ops)"]
            SECOPS_AGENT["serenity-agent-secops\n(Autonomous CVE Verification\n& Dedicated CVE DynamoDB Table)"]
            SES_AGENT["serenity-agent-ses\n(Suppression List & DNS\nTag: ManagedBy=serenity-ops)"]
            CVE_DDB[("Dedicated CVE Table\nsecops-cves")]
            SECOPS_AGENT <--> CVE_DDB
        end

        CW_ROUTER --> DDB
        BOT <--> DDB
        BOT -. "AssumeRole (Slack HITL Approval)" .-> CW_AGENT
        BOT -. "AssumeRole (Autonomous CVE Triage)" .-> SECOPS_AGENT
        BOT -. "AssumeRole (Slack HITL Approval)" .-> SES_AGENT
        API_LAMBDA -. "AssumeRole (Web HITL · RoleSessionName)" .-> CW_AGENT
        API_LAMBDA -. "AssumeRole (Read CVE Dashboard)" .-> SECOPS_AGENT
        API_LAMBDA -. "AssumeRole (Web HITL · RoleSessionName)" .-> SES_AGENT
    end

    CW_ROUTER -. "Block Kit Alert" .-> SLACK
    SLACK["💬 Slack Workspace\n(Socket Mode: Outbound WebSocket Only)"] <--> BOT
    EXT["🔌 Opt-in Terraform Integrations\n(GitLab · Datadog · GitHub · Grafana)"] <--> BOT
```

---

## Repository Structure

```text
terraform-aws-serenity-ops/
├── .github/workflows/ci.yml                # Automated CI: Terraform fmt/validate/test, TFLint, Trivy, Pytest & Frontend build
├── main.tf / variables.tf / outputs.tf     # Composable Root Module (enable_core / enable_bot / enable_cloudwatch / enable_secops / enable_ses)
├── versions.tf                             # Terraform >= 1.10 & required providers (aws, archive, random)
├── modules/
│   ├── serenity-core/                      # Serverless Core Hub & Live Web Console ($0/hr idle)
│   │   ├── dynamodb.tf                     # Central DynamoDB Hub table (Single-Table Design + native TTL)
│   │   ├── frontend.tf / api.tf / auth.tf  # Private S3 + CloudFront OAC + Edge IP Filter + Cognito/OIDC + API Lambda
│   │   ├── lambda/api/index.py             # Python 3.12 Live API handler (JWT auth, /api/state, /api/chat & Web HITL)
│   │   └── front/                          # Bilingual (EN / FR) React 18 + TypeScript + Tailwind Web Console
│   ├── serenity-bot/                       # Independently deployable AI Orchestrator module
│   │   ├── vpc.tf / routing.tf / ecs-cluster.tf # Dedicated VPC, Endpoints & ARM64 ECS Cluster (or BYO-ECS)
│   │   ├── ecs-service.tf / secrets.tf     # ECS ARM64 service, Scoped Observability IAM + Bedrock + sts:AssumeRole
│   │   └── bot/app/                        # Python 3.12 + LangGraph + AWS Bedrock + Slack Socket Mode agent
│   ├── serenity-cloudwatch/                # Independently deployable AWS CloudWatch Alarm Governance module
│   │   ├── main.tf / hub.tf / agent-role.tf# EventBridge Alarm Rule, SNS, Declarative Alarms, Hub Sync & Scoped IAM
│   │   └── lambda/alarm-router/index.py    # Python 3.12 ARM64 Hub state sync & Slack Block Kit RCA router
│   ├── serenity-secops/                    # Independently deployable SecOps CVE Triage & Tracking module ($0/hr idle)
│   │   ├── dynamodb.tf / hub.tf            # Dedicated CVE DynamoDB table (GSIs + History) & Hub Auto-Discovery
│   │   └── agent-role.tf                   # Scoped IAM role serenity-agent-secops (CVE table only, zero infra access)
│   └── serenity-ses/                       # Independently deployable AWS SES v2 Reputation module
│       ├── main.tf / hub.tf / agent-role.tf# Optional Dedicated IP Pool, SNS/SQS+DLQ, Hub Auto-Discovery & Scoped IAM
│       └── lambda/store-reports/index.js   # Node.js 26 ARM64 (AWS SDK v3) Bounce/Complaint processor
├── examples/
│   ├── bot/                                # Standalone Serenity-Bot deployment example (Slack-only or Hub-connected)
│   └── full/                               # Full-suite deployment example (Core Hub + Web Console + Bot + CloudWatch + SES)
└── docs/                                   # Architecture, Deployment Guide, Slack App Manifest & assets
```

---

## Security & IAM Governance

`serenity-bot` and its domain sub-agents use a 3-layer permission model (see [`SECURITY.md`](../SECURITY.md) for the full threat model):

1. **Mode 1 (`READ AUTO`):**
   The base orchestrator uses a least-privilege observability read-only IAM policy (`cloudwatch:Describe*/GetMetric*`, `logs:FilterLogEvents/Get*/Describe*`, `ecs:Describe*/List*`, `rds:Describe*`, `cloudtrail:LookupEvents`, `dynamodb:DescribeTable/ListTables`, `lambda:GetFunctionConfiguration/ListFunctions` — excluding `s3:GetObject` and application DynamoDB item reads unless explicitly opted in via `enable_aws_readonly_access`) alongside Terraform-enabled connectors to investigate alerts, correlate logs/commits, and answer chat queries without permission to mutate infrastructure.
2. **Mode 2 (`WRITE ON APPROVAL`):**
   When a remediation or resource creation is proposed, the action enters a `PENDING` state and displays the exact payload in Slack and the Web Console. Execution only happens after an operator clicks **Approve**.
3. **Tag-Scoped IAM Write Boundaries (`ManagedBy=serenity-ops`):**
   Domain sub-agents have ABAC-scoped write permissions. For example, `serenity-agent-cw` can list existing alarms, create new alarms only when passing `aws:RequestTag/ManagedBy = "serenity-ops"` (with an explicit `Deny` blocking overwrites on alarms carrying another `ManagedBy` tag such as `ManagedBy=terraform`), and delete only alarms carrying its tag, enforced by AWS IAM:
   ```json
   "Condition": {
     "StringEquals": {
       "aws:ResourceTag/ManagedBy": "serenity-ops"
     }
   }
   ```

### Web Console Edge Security & Authentication (`dashboard_allowed_ips` & `dashboard_auth_mode`)
- **Fail-Closed Zero-Cost IPv4 & IPv6 Edge Filtering:** A CloudFront Function (`viewer-request`) is always attached to the Web Console distribution and enforces your IP policy at the edge before requests reach S3 or the Live API Lambda, without requiring AWS WAF. By default (`dashboard_allowed_ips = []`), all requests are denied (`403 Forbidden`) until you specify allowed CIDRs (e.g., `["203.0.113.10/32", "2a01:e0a:123:456::/64"]`, or explicitly `["0.0.0.0/0"]`).
- **Dual-Stack Handling:** If you only specify IPv4 CIDRs in `dashboard_allowed_ips`, `serenity-ops` automatically disables IPv6 (`AAAA`) records on the CloudFront distribution (`is_ipv6_enabled = false`) so dual-stack browsers do not connect over IPv6 and get blocked.
- **Cognito / OIDC Operator Authentication (PKCE + Server-Side JWT Verification):** Enabled by default (`dashboard_auth_mode = "cognito"` at `$0/mo` Free Tier up to 10,000 MAU, or `"oidc"` for BYO Okta, Microsoft Entra ID, Google Workspace, Authentik, or Keycloak). Self-signup is disabled (`allow_admin_create_user_only = true`); setting `dashboard_cognito_admin_emails` pre-provisions users in the `serenity-admins` group and triggers AWS Cognito to immediately email each address a 7-day temporary password on `terraform apply`. The React console performs an OAuth 2.0 Authorization Code + PKCE flow, sends `Authorization: Bearer <jwt>` on all `/api/*` requests, and the Live API Lambda cryptographically verifies RS256/RS384/RS512 signatures against the provider's JWKS and enforces optional group RBAC (`dashboard_oidc_allowed_groups`). Operator identities are logged in DynamoDB Hub and passed to `sts:AssumeRole` (`RoleSessionName`) for end-to-end AWS CloudTrail attribution.
- **API PII Masking (`GET /api/state`):** Account IDs are masked (`********9012`), bounced SES email addresses are pseudonymized (`j***t@domain.com`), and secrets/tokens/ARNs are redacted before responses reach the browser.

---

## Network & Cost Architecture

Because **`serenity-core`, `serenity-cloudwatch`, `serenity-secops`, and `serenity-ses` (default shared IP mode) are 100% serverless** (`DynamoDB PAY_PER_REQUEST` + `Private S3` + `CloudFront OAC` + `AWS Cognito Free Tier` + `EventBridge / SNS / SQS` + `ARM64 Lambda`), deploying the Core Hub, Web Console, and domain governance modules requires no VPC, NAT Gateway, or ECS cluster ($0.00/hour idle cost).

Networking and compute resources are provisioned only when you deploy `serenity-bot`:

1. **Default Self-Contained Mode (`cluster_arn = ""`, `create_vpc = true`):**
   `serenity-bot` provisions its own dedicated VPC, public/private subnets, NAT Gateway (`single_nat_gateway = true` for a single shared NAT Gateway, or `false` for multi-AZ), an S3 Gateway VPC Endpoint (plus an optional Bedrock Runtime Interface VPC Endpoint, disabled by default via `enable_bedrock_endpoint = false` to avoid 3-AZ hourly charges when NAT is active), and an ARM64 ECS Managed Instances cluster.
2. **Bring-Your-Own ECS Cluster (`cluster_arn = "arn:aws:ecs:..."`):**
   When you provide an existing `cluster_arn` (with `capacity_provider_name` and `subnet_ids`), `serenity-bot` skips VPC, NAT Gateway, VPC Endpoint, and ECS cluster creation, and runs the bot service directly inside your cluster.
3. **Bring-Your-Own VPC (`cluster_arn = ""`, `create_vpc = false`):**
   Provisions the `serenity-bot` ECS Managed Instances cluster and VPC Endpoints inside your existing `existing_vpc_id` and `subnet_ids`.
4. **Container Image (Pinned `:0.1.5` Image vs Private AWS ECR):**
   - **By default (`create_ecr_repository = false`):** `serenity-bot` pulls `ghcr.io/e-serenity/serenity-bot:0.1.5` so `terraform apply` works out of the box with a reproducible SemVer tag without a local Docker build step.
   - **For production (`create_ecr_repository = true`):** Terraform provisions a private `aws_ecr_repository` in your AWS account and points ECS to it so you do not depend on an external registry. See the **[`modules/serenity-bot` guide](../modules/serenity-bot/README.md#container-image-default-015-vs-private-aws-ecr-recommended-for-production)** for the `docker buildx build --platform linux/arm64` commands to build and push your image.

---

## LLM Models: AWS Bedrock & Resilient Fallback

Serenity-Bot uses the unified **AWS Bedrock Converse API** (`ChatBedrockConverse`) with a 100% AWS-native primary + fallback routing chain by default:
* **Primary (AWS Bedrock — `global.amazon.ergo-1.0` by default):** Uses Amazon Ergo (open-weights MoE reasoning model, 1M context window, zero data retention under AWS Nitro, $1/$3 per 1M tokens) for cost-efficient, high-context RCA.
* **Built-In Fallback (AWS Bedrock — `global.anthropic.claude-sonnet-5-5` by default):** Configured via `llm_fallback_provider = "bedrock"` and `llm_fallback_model = "global.anthropic.claude-sonnet-5-5"`, ensuring automatic failover if the primary model is throttled or unavailable while keeping all prompts strictly inside AWS Bedrock.
* **Regional Data Residency & Custom Providers:** Override `llm_primary_model` / `llm_fallback_model` (or `CLAUDE_MODEL` in Secrets Manager) for geographic profiles:
  * **US geo:** `us.amazon.ergo-1.0` + `us.anthropic.claude-sonnet-5-5` *(keeps data within US/Canada regions)*
  * **EU geo:** `eu.anthropic.claude-sonnet-5-5` with `llm_fallback_provider = "none"` *(keeps data strictly within EU regions)*
  * **External Fallback (Opt-in):** Set `llm_fallback_provider` to `openai`, `gemini`, or `anthropic` with the corresponding API key if cross-cloud failover is desired.
