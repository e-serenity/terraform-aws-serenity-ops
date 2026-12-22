# 🛡️ Serenity-SecOps (`modules/serenity-secops`)

**Autonomous CVE Verification Sub-Agent (`serenity-agent-secops`), Dedicated Vulnerability DynamoDB Table & Service/History Analytics.**

[![Terraform Module](https://img.shields.io/badge/Terraform_Registry-e--serenity%2Fserenity--ops%2Faws%2F%2Fmodules%2Fserenity--secops-7B42BC?style=flat-square&logo=terraform&logoColor=white)](https://registry.terraform.io/modules/e-serenity/serenity-ops/aws/latest/submodules/serenity-secops)
[![AWS DynamoDB](https://img.shields.io/badge/AWS-DynamoDB_%7C_IAM_Scoped_Sub--Agent-FF9900?style=flat-square&logo=amazon-web-services&logoColor=white)](https://aws.amazon.com/dynamodb/)
[![Scale-to-Zero](https://img.shields.io/badge/Cost-Scale--to--Zero_($0%2Fhr_idle)-10B981?style=flat-square)](#deployment-modes)

`source = "e-serenity/serenity-ops/aws//modules/serenity-secops"`

## Why `serenity-secops`?

Security scanners (Trivy, AWS Inspector, Dependabot, Snyk, GitLab/GitHub Security) flood Slack channels with raw CVE notifications, leaving teams without a clear view of which CVEs are actually patchable, which services are affected, or whether tickets already exist.

**`serenity-secops`** provisions a zero-idle-cost ($0.00/hr) serverless CVE governance module for **[Serenity-Ops](https://github.com/e-serenity/terraform-aws-serenity-ops)**:

- **Dedicated CVE DynamoDB Table (`PAY_PER_REQUEST`):** Stores verified vulnerability records (`PK = SERVICE#<slug>`, `SK = CVE#<id>`) with `status-index` and `cve-id-index` GSIs alongside daily history snapshots (`PK = HISTORY`, `SK = DATE#<YYYY-MM-DD>` tracking `total`, `new`, and `closed` CVEs).
- **Autonomous Scoped Sub-Agent (`serenity-agent-secops`):** When `serenity-bot` receives a CVE alert on Slack and discovers `MOD#serenity-secops` in `serenity-ops-hub`, it delegates verification (OSV.dev + repository/context checks) and autonomous DynamoDB upserts via `sts:AssumeRole` with zero access to application infrastructure.
- **Status + Patch Feasibility Model:** Tracks both lifecycle `status` (`OPEN`, `IN_PROGRESS`, `MITIGATED`, `NOT_APPLICABLE`, `CLOSED`) and patchability (`feasible: true/false` with `feasibility_reason`, `fixed_version`, and `ticket_urls`).
- **Live Web Console Analytics (`SecOpsModule`):** Displays per-service feasibility & criticality stacked charts with direct ticket links, plus an interactive daily history chart (Total, New, Closed).

## Deployment Modes

### Option 1: Coupled via Root Module (Recommended)

```hcl
module "serenity_ops" {
  source  = "e-serenity/serenity-ops/aws"
  version = "~> 0.1"

  project_name  = "serenity-ops"
  environment   = "prod"
  region        = "eu-west-3"
  enable_core   = true
  enable_bot    = true
  enable_secops = true

  secops_enable_pitr                 = true
  secops_deletion_protection_enabled = true
}
```

### Option 2: Direct Submodule Deployment

```hcl
module "secops" {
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

## Scoped Sub-Agent IAM Boundary (`serenity-agent-secops`)

When `enable_serenity_agent = true`, the module provisions `${var.name_prefix}-serenity-agent-secops` tagged `ManagedBy=serenity-ops`:
- **Write Scope:** `dynamodb:BatchGetItem`, `dynamodb:DescribeTable`, `dynamodb:GetItem`, `dynamodb:PutItem`, `dynamodb:Query`, `dynamodb:Scan`, and `dynamodb:UpdateItem` strictly restricted to the dedicated CVE table ARN and its GSIs.
- **Zero Infrastructure Access:** Cannot delete items/tables, read application S3 buckets, or modify compute/networking resources.

<!-- BEGIN_TF_DOCS -->
## Requirements

| Name | Version |
|------|---------|
| <a name="requirement_terraform"></a> [terraform](#requirement\_terraform) | >= 1.10.0 |
| <a name="requirement_aws"></a> [aws](#requirement\_aws) | >= 6.0.0 |

## Providers

| Name | Version |
|------|---------|
| <a name="provider_aws"></a> [aws](#provider\_aws) | >= 6.0.0 |

## Modules

No modules.

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_agent_trusted_principal_arns"></a> [agent_trusted_principal_arns](#input\_agent_trusted_principal_arns) | Optional list of IAM principal ARNs allowed to assume serenity-agent-secops (defaults to the current AWS account root when empty; restrict to Serenity-Bot ECS task role ARN and Core Dashboard API role ARN in production) | `list(string)` | `[]` | no |
| <a name="input_cve_table_name"></a> [cve_table_name](#input\_cve_table_name) | Optional custom name for the dedicated CVE tracking DynamoDB table (defaults to '<name_prefix>-secops-cves') | `string` | `""` | no |
| <a name="input_deletion_protection_enabled"></a> [deletion_protection_enabled](#input\_deletion_protection_enabled) | Enable deletion protection on the dedicated CVE DynamoDB table | `bool` | `false` | no |
| <a name="input_enable_pitr"></a> [enable_pitr](#input\_enable_pitr) | Enable Point-in-Time Recovery (PITR) on the dedicated CVE DynamoDB table | `bool` | `false` | no |
| <a name="input_enable_serenity_agent"></a> [enable_serenity_agent](#input\_enable_serenity_agent) | Provision the scoped IAM role serenity-agent-secops for autonomous CVE verification and DynamoDB updates by Serenity-Bot and Dashboard API read access | `bool` | `true` | no |
| <a name="input_environment"></a> [environment](#input\_environment) | Deployment environment registered in Serenity-Ops Hub (e.g., dev, preprod, prod) | `string` | `"preprod"` | no |
| <a name="input_name_prefix"></a> [name_prefix](#input\_name_prefix) | Prefix applied to all created Serenity-SecOps DynamoDB and IAM resources | `string` | `"serenity-ops"` | no |
| <a name="input_serenity_ops_table_name"></a> [serenity_ops_table_name](#input\_serenity_ops_table_name) | Optional Serenity-Ops DynamoDB Hub table name for auto-discovery registration (leave empty '' for standalone mode) | `string` | `""` | no |
| <a name="input_tags"></a> [tags](#input\_tags) | Additional tags applied to all resources created by this module | `map(string)` | `{}` | no |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_agent_role_arn"></a> [agent_role_arn](#output\_agent_role_arn) | ARN of the scoped IAM role serenity-agent-secops for AI orchestrator delegation and Web Console reads (null when enable_serenity_agent = false) |
| <a name="output_cve_table_arn"></a> [cve_table_arn](#output\_cve_table_arn) | ARN of the dedicated DynamoDB table storing verified CVEs and daily history snapshots |
| <a name="output_cve_table_name"></a> [cve_table_name](#output\_cve_table_name) | Name of the dedicated DynamoDB table storing verified CVEs and daily history snapshots |
<!-- END_TF_DOCS -->
