# Contributing to Serenity-Ops

Thank you for contributing to **Serenity-Ops**. This repository is structured as a modular Terraform and full-stack monorepo so every component can be developed together while remaining independently deployable.

## Monorepo Structure

```text
terraform-aws-serenity-ops/
├── main.tf / variables.tf / outputs.tf   # Composable Root Module (Terraform Registry entrypoint)
├── modules/                              # Independently deployable Terraform submodules
│   ├── serenity-core/                    # Serverless Core Hub (DynamoDB Hub, CloudFront Web Console, Cognito/OIDC & Live API)
│   │   ├── dynamodb.tf / frontend.tf / api.tf / auth.tf
│   │   ├── lambda/api/index.py           # Python 3.12 ARM64 Serverless Live API (JWT auth, /api/state, /api/chat & HITL)
│   │   └── front/                        # React 18 + TypeScript + Vite + TailwindCSS Web Console (EN / FR)
│   ├── serenity-bot/                     # AI Orchestrator (VPC/Endpoints/ECS Cluster or BYO-ECS, Bedrock, Slack, Python)
│   ├── serenity-cloudwatch/              # CloudWatch Alarm Governance (EventBridge, SNS, Router Lambda, Declarative Alarms & Sub-Agent)
│   └── serenity-ses/                     # AWS SES v2 Reputation, Dedicated IP Pool, Bounce Lambda & Sub-Agent
├── examples/
│   ├── bot/                              # Standalone Serenity-Bot submodule example
│   └── full/                             # Root module deployment example (Core Hub + Web Console + Bot + CloudWatch + SES)
└── docs/                                 # Setup guides, Slack manifest, and architecture assets
```

## Local Development & Verification

### 1. Web Console (`modules/serenity-core/front/app`)
Run the interactive Web Console locally with the built-in Demo Simulator (`EN / FR`):

```bash
cd modules/serenity-core/front/app
npm install
npm run dev
```

When modifying the frontend, rebuild and sync the production bundle so `modules/serenity-core/front/output/` stays up to date for Terraform deployments:

```bash
cd modules/serenity-core/front/app
npm run sync:output
# Or via Docker / fallback script:
# cd modules/serenity-core/front && ./build.sh
```

### 2. Python Serverless Lambdas & `serenity-bot` Tests
```bash
# Check Live API & CloudWatch Alarm Router Lambda syntax & run unit tests
python3 -m py_compile modules/serenity-core/lambda/api/index.py modules/serenity-cloudwatch/lambda/alarm-router/index.py
PYTHONPATH=modules/serenity-core/lambda/api pytest -q modules/serenity-core/lambda/api/test_index.py
PYTHONPATH=modules/serenity-cloudwatch/lambda/alarm-router pytest -q modules/serenity-cloudwatch/lambda/alarm-router/test_index.py

# Run Serenity-Bot unit & offline LLM eval tests
cd modules/serenity-bot/bot
uv run pytest -q
```

### 3. Terraform Formatting, Validation & Tests
Before submitting a Pull Request, format, validate, lint, and test the root module, submodules under `modules/*`, and `examples/*`:

```bash
terraform fmt -recursive
terraform init -backend=false && terraform validate && terraform test
terraform -chdir=modules/serenity-core init -backend=false && terraform -chdir=modules/serenity-core validate
terraform -chdir=modules/serenity-bot init -backend=false && terraform -chdir=modules/serenity-bot validate
terraform -chdir=modules/serenity-cloudwatch init -backend=false && terraform -chdir=modules/serenity-cloudwatch validate
terraform -chdir=modules/serenity-ses init -backend=false && terraform -chdir=modules/serenity-ses validate
tflint --init && tflint --recursive

# Regenerate README Inputs/Outputs tables when variables or outputs change
terraform-docs -c .terraform-docs.yml .
```

## Coding Standards

- **Language:** Write all code, variable descriptions, outputs, and documentation (`README.md`) in English.
- **Comments:** Avoid comments that restate resource or variable names. Add concise English comments only when explaining non-obvious architectural trade-offs or security boundaries.
- **License:** All contributions are licensed under the [Apache License 2.0](LICENSE).
