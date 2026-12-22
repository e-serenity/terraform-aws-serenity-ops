locals {
  enable_core       = var.create && var.enable_core
  enable_bot        = var.create && var.enable_bot
  enable_ses        = var.create && var.enable_ses
  enable_cloudwatch = var.create && var.enable_cloudwatch
  enable_secops     = var.create && var.enable_secops

  # Deterministic DynamoDB Hub table name when Core Hub is created so count conditions remain known at plan time
  resolved_hub_table_name = local.enable_core && var.enable_dynamodb_hub ? (
    coalesce(var.dynamodb_hub_table_name, "${var.project_name}-${var.environment}-hub")
  ) : var.dynamodb_table_name

  ses_name_prefix    = coalesce(var.ses_name_prefix, "${var.project_name}-${var.environment}")
  cw_name_prefix     = coalesce(var.cw_name_prefix, "${var.project_name}-${var.environment}")
  secops_name_prefix = coalesce(var.secops_name_prefix, "${var.project_name}-${var.environment}")
}

module "serenity_core" {
  count  = local.enable_core ? 1 : 0
  source = "./modules/serenity-core"

  project_name = var.project_name
  environment  = var.environment
  region       = var.region
  tags         = var.tags

  enable_dynamodb_hub     = var.enable_dynamodb_hub
  dynamodb_hub_table_name = var.dynamodb_hub_table_name
  dynamodb_enable_pitr    = var.dynamodb_enable_pitr

  enable_dashboard           = var.enable_dashboard
  dashboard_allowed_ips      = var.dashboard_allowed_ips
  dashboard_price_class      = var.dashboard_price_class
  dashboard_s3_force_destroy = var.dashboard_s3_force_destroy

  dashboard_auth_mode                   = var.dashboard_auth_mode
  dashboard_cognito_domain_prefix       = var.dashboard_cognito_domain_prefix
  dashboard_cognito_admin_emails        = var.dashboard_cognito_admin_emails
  dashboard_cognito_mfa_configuration   = var.dashboard_cognito_mfa_configuration
  dashboard_additional_callback_urls    = var.dashboard_additional_callback_urls
  dashboard_oidc_issuer_url             = var.dashboard_oidc_issuer_url
  dashboard_oidc_client_id              = var.dashboard_oidc_client_id
  dashboard_oidc_authorization_endpoint = var.dashboard_oidc_authorization_endpoint
  dashboard_oidc_token_endpoint         = var.dashboard_oidc_token_endpoint
  dashboard_oidc_logout_endpoint        = var.dashboard_oidc_logout_endpoint
  dashboard_oidc_scopes                 = var.dashboard_oidc_scopes
  dashboard_oidc_allowed_groups         = var.dashboard_oidc_allowed_groups
}

module "serenity_bot" {
  count  = local.enable_bot ? 1 : 0
  source = "./modules/serenity-bot"

  depends_on = [module.serenity_core]

  application         = var.bot_application
  environment         = var.environment
  region              = var.region
  region_backup       = var.bot_region_backup
  dynamodb_table_name = local.resolved_hub_table_name
  tags                = var.tags

  create_secrets           = var.bot_create_secrets
  existing_secret_arn      = var.bot_existing_secret_arn
  initial_secrets          = var.bot_initial_secrets
  image                    = var.bot_image
  create_ecr_repository    = var.bot_create_ecr_repository
  ecr_image_tag            = var.bot_ecr_image_tag
  ecr_image_tag_mutability = var.bot_ecr_image_tag_mutability
  ecr_force_delete         = var.bot_ecr_force_delete
  enable_execute_command   = var.bot_enable_execute_command
  readonly_root_filesystem = var.bot_readonly_root_filesystem
  cpu                      = var.bot_cpu
  memory                   = var.bot_memory

  cluster_arn            = var.cluster_arn
  capacity_provider_name = var.capacity_provider_name
  subnet_ids             = var.subnet_ids

  create_vpc                       = var.create_vpc
  vpc_cidr                         = var.vpc_cidr
  availability_zones               = var.availability_zones
  public_subnet_cidrs              = var.public_subnet_cidrs
  private_subnet_cidrs             = var.private_subnet_cidrs
  enable_nat_gateway               = var.enable_nat_gateway
  single_nat_gateway               = var.single_nat_gateway
  existing_vpc_id                  = var.existing_vpc_id
  existing_private_route_table_ids = var.existing_private_route_table_ids
  enable_s3_endpoint               = var.enable_s3_endpoint
  enable_bedrock_endpoint          = var.enable_bedrock_endpoint

  ecs_cluster_name            = var.ecs_cluster_name
  ecs_container_insights      = var.ecs_container_insights
  ecs_allowed_instance_types  = var.ecs_allowed_instance_types
  ecs_instance_min_vcpu       = var.ecs_instance_min_vcpu
  ecs_instance_min_memory_mib = var.ecs_instance_min_memory_mib
  ecs_burstable_performance   = var.ecs_burstable_performance

  enable_datadog           = var.enable_datadog
  enable_gitlab            = var.enable_gitlab
  gitlab_allowed_namespace = var.gitlab_allowed_namespace
  enable_github            = var.enable_github
  enable_grafana           = var.enable_grafana
  history_retention_days   = var.history_retention_days

  llm_primary_provider         = var.llm_primary_provider
  llm_primary_model            = var.llm_primary_model
  llm_fallback_provider        = var.llm_fallback_provider
  llm_fallback_model           = var.llm_fallback_model
  max_token_budget             = var.max_token_budget
  max_tool_iterations          = var.max_tool_iterations
  enable_pii_redaction         = var.enable_pii_redaction
  enable_aws_readonly_access   = var.bot_enable_aws_readonly_access
  additional_task_iam_policies = var.bot_additional_task_iam_policies

  enable_platform_alarms              = var.enable_platform_alarms
  platform_alert_slack_channel        = var.platform_alert_slack_channel
  platform_alarms_cpu_threshold       = var.platform_alarms_cpu_threshold
  platform_alarms_memory_threshold    = var.platform_alarms_memory_threshold
  platform_alarms_error_log_threshold = var.platform_alarms_error_log_threshold

  slack_allowed_channel_ids   = var.slack_allowed_channel_ids
  slack_allowed_user_ids      = var.slack_allowed_user_ids
  slack_allow_direct_messages = var.slack_allow_direct_messages
  secops_enable_osv_lookup    = var.secops_enable_osv_lookup

  application_context = var.application_context
}

module "serenity_ses" {
  count  = local.enable_ses ? 1 : 0
  source = "./modules/serenity-ses"

  depends_on = [module.serenity_core]

  name_prefix             = local.ses_name_prefix
  environment             = var.environment
  serenity_ops_table_name = local.resolved_hub_table_name
  enable_serenity_agent   = var.ses_enable_agent
  agent_trusted_principal_arns = concat(
    local.enable_bot ? [module.serenity_bot[0].tasks_iam_role_arn] : [],
    local.enable_core && var.enable_dashboard ? [module.serenity_core[0].dashboard_api_role_arn] : [],
  )
  enable_dedicated_ip_pool = var.ses_enable_dedicated_ip_pool
  tags                     = var.tags
}

module "serenity_cloudwatch" {
  count  = local.enable_cloudwatch ? 1 : 0
  source = "./modules/serenity-cloudwatch"

  depends_on = [module.serenity_core]

  name_prefix             = local.cw_name_prefix
  environment             = var.environment
  serenity_ops_table_name = local.resolved_hub_table_name
  history_retention_days  = var.history_retention_days
  enable_serenity_agent   = var.cw_enable_agent
  agent_trusted_principal_arns = concat(
    local.enable_bot ? [module.serenity_bot[0].tasks_iam_role_arn] : [],
    local.enable_core && var.enable_dashboard ? [module.serenity_core[0].dashboard_api_role_arn] : [],
  )

  enable_eventbridge_ingestion = var.cw_enable_eventbridge_ingestion
  eventbridge_alarm_states     = var.cw_eventbridge_alarm_states
  alarm_name_prefixes          = var.cw_alarm_name_prefixes
  exclude_alarm_name_prefixes = distinct(concat(
    var.cw_exclude_alarm_name_prefixes,
    local.enable_bot && var.enable_platform_alarms && trimspace(var.platform_alert_slack_channel) != "" ? [
      "${var.bot_application}-${var.environment}-"
    ] : []
  ))

  create_sns_topic       = var.cw_create_sns_topic
  existing_sns_topic_arn = var.cw_existing_sns_topic_arn
  slack_channel          = var.cw_slack_channel
  enable_slack_secrets   = trimspace(var.cw_slack_secrets_arn) != "" || local.enable_bot
  slack_secrets_arn = trimspace(var.cw_slack_secrets_arn) != "" ? var.cw_slack_secrets_arn : (
    local.enable_bot ? module.serenity_bot[0].secrets_manager_secret_arn : ""
  )

  metric_alarms = var.cw_metric_alarms
  tags          = var.tags
}

module "serenity_secops" {
  count  = local.enable_secops ? 1 : 0
  source = "./modules/serenity-secops"

  depends_on = [module.serenity_core]

  name_prefix                 = local.secops_name_prefix
  environment                 = var.environment
  serenity_ops_table_name     = local.resolved_hub_table_name
  cve_table_name              = var.secops_cve_table_name
  enable_pitr                 = var.secops_enable_pitr
  deletion_protection_enabled = var.secops_deletion_protection_enabled
  enable_serenity_agent       = var.secops_enable_agent
  agent_trusted_principal_arns = concat(
    local.enable_bot ? [module.serenity_bot[0].tasks_iam_role_arn] : [],
    local.enable_core && var.enable_dashboard ? [module.serenity_core[0].dashboard_api_role_arn] : [],
  )
  tags = var.tags
}
