# Dual AI Agent System

A serverless dual AI agent system deployed on AWS using CDK. Features a conversational assistant with memory and a designer agent for image generation.

## Architecture

- **Conversational Agent**: Claude Sonnet 4.6 via Amazon Bedrock with DynamoDB memory
  - Persistent conversation history (30-day retention)
  - Session-based chat with history retrieval
- **Designer Agent**: Stable Image Ultra via Amazon Bedrock with S3 storage
- **Infrastructure**: AWS CDK (TypeScript)
- **Frontend**: Static web application with cost monitoring dashboard

## Project Structure

```
.
├── infrastructure/          # CDK infrastructure code
├── lambda/
│   ├── conversational-agent/  # Conversational agent Lambda
│   ├── designer-agent/        # Designer agent Lambda
│   └── cost-monitoring/       # Cost monitoring Lambda
├── shared/
│   └── types/              # Shared TypeScript types
├── frontend/               # Static web application
└── scripts/                # Utility scripts (cleanup, etc.)
```

## Prerequisites

- Node.js 20+
- AWS CLI configured with credentials
- AWS CDK CLI (`npm install -g aws-cdk`)

## Getting Started

1. Install dependencies:
```bash
npm install
```

2. Build all packages:
```bash
npm run build
```

3. Bootstrap CDK (first time only):
```bash
cd infrastructure
cdk bootstrap
```

4. Deploy the stack:
```bash
cdk deploy
```

5. Note the outputs (API Gateway URL, Frontend URL, etc.)

## Cost Monitoring

Access the cost monitoring dashboard at `https://{frontend-url}/costs.html` to view:
- Current month spending
- Cost breakdown by service
- Historical cost trends

## Cleanup

To destroy all resources and avoid ongoing costs:

```bash
npm run cleanup
```

Or manually:
```bash
cd infrastructure
cdk destroy
```

## Development

- `npm run build` - Build all packages
- `npm run test` - Run all tests
- `npm run watch` - Watch mode for development

## Security Note

This is a POC configuration with simplified security:
- No API authentication
- Public API endpoints
- Simplified IAM permissions

For production use, implement proper authentication, encryption, and security hardening.
