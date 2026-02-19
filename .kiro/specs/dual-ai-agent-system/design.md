# Design Document: Dual AI Agent System

## Overview

This document describes the design for a serverless dual AI agent system deployed on AWS using CDK. The system consists of two specialized agents: a conversational assistant with memory capabilities and a designer agent for image generation. The architecture prioritizes simplicity for POC purposes while maintaining comprehensive tracing and easy resource cleanup.

### Key Design Decisions

1. **AWS Bedrock for AI Models** - Using Amazon Bedrock provides access to top-tier models (Claude Sonnet 4.6 for conversation, Stable Image Ultra for images) with built-in AWS integration
2. **DynamoDB for Memory** - Serverless, scalable, and cost-effective for conversation history storage
3. **CloudWatch for Tracing** - Native AWS integration with structured logging and X-Ray tracing
4. **API Gateway REST API** - Simple HTTP endpoints without authentication for POC
5. **TypeScript for Lambda Functions** - Type-safe code, seamless CDK integration, excellent AWS SDK v3 support, shared types between infrastructure and runtime
6. **CDK in TypeScript** - Type-safe infrastructure as code with excellent AWS service coverage, shared language with Lambda functions
7. **Static Website on S3/CloudFront** - Simple, cost-effective frontend hosting for POC with optional CDN
8. **Cost Monitoring via API** - Real-time cost visibility through dedicated Lambda and frontend dashboard

## Architecture

### High-Level Architecture

```mermaid
graph TB
    User[User Browser]
    
    subgraph "Frontend Layer"
        Frontend[S3 Static Website / CloudFront]
        Dashboard[Dashboard]
        Chat[Chat Interface]
        Designer[Designer Interface]
        Costs[Cost Monitor]
    end
    
    subgraph "API Layer"
        APIGW[API Gateway]
    end
    
    subgraph "Compute Layer"
        ConvLambda[Conversational Agent Lambda]
        DesignLambda[Designer Agent Lambda]
        CostLambda[Cost Monitoring Lambda]
    end
    
    subgraph "AI Services"
        Bedrock[Amazon Bedrock]
        Claude[Claude Sonnet 4.6]
        SD[Stable Image Ultra]
    end
    
    subgraph "Storage Layer"
        DDB[DynamoDB - Conversation History]
        S3Images[S3 - Generated Images]
    end
    
    subgraph "Observability"
        CW[CloudWatch Logs]
        XRay[X-Ray Tracing]
        CE[Cost Explorer]
    end
    
    User -->|HTTPS| Frontend
    Frontend --> Dashboard
    Frontend --> Chat
    Frontend --> Designer
    Frontend --> Costs
    
    Dashboard -->|API Calls| APIGW
    Chat -->|POST /conversational| APIGW
    Designer -->|POST /designer| APIGW
    Costs -->|GET /costs| APIGW
    
    APIGW -->|/conversational| ConvLambda
    APIGW -->|/designer| DesignLambda
    APIGW -->|/costs| CostLambda
    
    ConvLambda -->|Invoke Model| Bedrock
    Bedrock -->|Use| Claude
    ConvLambda -->|Read/Write| DDB
    
    DesignLambda -->|Invoke Model| Bedrock
    Bedrock -->|Use| SD
    DesignLambda -->|Store Images| S3Images
    
    CostLambda -->|Query Costs| CE
    
    ConvLambda -.->|Logs & Traces| CW
    ConvLambda -.->|Traces| XRay
    DesignLambda -.->|Logs & Traces| CW
    DesignLambda -.->|Traces| XRay
    CostLambda -.->|Logs| CW
```

### Component Interaction Flow

**Conversational Agent Flow:**
1. Client sends POST request to `/conversational` endpoint
2. API Gateway invokes Conversational Agent Lambda
3. Lambda retrieves conversation history from DynamoDB
4. Lambda invokes Claude Sonnet 4.6 via Bedrock with context
5. Lambda stores new interaction in DynamoDB
6. Lambda returns response to client
7. All steps logged to CloudWatch with X-Ray tracing

**Designer Agent Flow:**
1. Client sends POST request to `/designer` endpoint with idea description
2. API Gateway invokes Designer Agent Lambda
3. Lambda invokes Stable Image Ultra via Bedrock
4. Lambda stores generated image in S3
5. Lambda returns S3 URL to client
6. All steps logged to CloudWatch with X-Ray tracing

## Components and Interfaces

### 1. CDK Stack (TypeScript)

**Purpose:** Define and deploy all AWS infrastructure

**Key Resources:**
- API Gateway REST API with two endpoints
- Two Lambda functions (Python 3.12 runtime)
- DynamoDB table for conversation history
- S3 bucket for generated images
- IAM roles and policies
- CloudWatch log groups
- Resource tags for cost tracking

**Configuration:**
```typescript
// Pseudo-interface for CDK Stack
class DualAgentStack {
  // Core infrastructure
  api: RestApi
  conversationalLambda: Function
  designerLambda: Function
  
  // Storage
  conversationTable: Table
  imageBucket: Bucket
  
  // Observability
  logGroups: LogGroup[]
  
  // Tags applied to all resources
  tags: {
    Project: "dual-ai-agent-system"
    Environment: "poc"
    ManagedBy: "cdk"
  }
}
```

### 2. Conversational Agent Lambda

**Purpose:** Handle conversational requests with memory and context

**Runtime:** Node.js 20.x (TypeScript)

**Environment Variables:**
- `CONVERSATION_TABLE_NAME`: DynamoDB table name
- `BEDROCK_MODEL_ID`: Claude model identifier
- `AWS_XRAY_TRACING_ENABLED`: Enable X-Ray

**Handler Interface:**
```typescript
interface ConversationalRequest {
  user_id: string;
  message: string;
  session_id?: string;
}

interface ConversationalResponse {
  response: string;
  session_id: string;
  timestamp: string;
}

export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  // Handler implementation
};
```

**Key Functions:**
- `retrieveConversationHistory(userId: string, sessionId: string, limit: number = 10)` - Get recent messages
- `invokeBedrockModel(prompt: string, conversationHistory: Message[])` - Call Claude with context
- `storeInteraction(userId: string, sessionId: string, userMessage: string, assistantResponse: string)` - Persist to DynamoDB
- `handleSpecialCommands(message: string)` - Process notes, orders, tables, counting requests

### 3. Designer Agent Lambda

**Purpose:** Generate images from textual descriptions

**Runtime:** Node.js 20.x (TypeScript)

**Environment Variables:**
- `IMAGE_BUCKET_NAME`: S3 bucket name
- `BEDROCK_MODEL_ID`: Stable Image Ultra model identifier
- `AWS_XRAY_TRACING_ENABLED`: Enable X-Ray

**Handler Interface:**
```typescript
interface ImageConfig {
  width?: number;  // default 1024
  height?: number; // default 1024
  cfg_scale?: number; // default 7.0
  steps?: number; // default 50
}

interface DesignerRequest {
  user_id: string;
  idea_description: string;
  image_config?: ImageConfig;
}

interface DesignerResponse {
  image_url: string;
  image_key: string;
  timestamp: string;
}

export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  // Handler implementation
};
```

**Key Functions:**
- `validateDescription(description: string): boolean` - Ensure description meets minimum requirements
- `invokeBedrockImageModel(prompt: string, config: ImageConfig)` - Call Stable Image Ultra
- `storeImageToS3(imageData: Buffer, userId: string)` - Save to S3 with metadata
- `generatePresignedUrl(bucket: string, key: string, expiration: number = 3600)` - Create accessible URL

### 4. API Gateway REST API

**Purpose:** Provide HTTP endpoints for both agents and cost monitoring

**Endpoints:**

```
POST /conversational
  - No authentication (POC)
  - CORS enabled
  - Request body: JSON with user_id, message, session_id
  - Response: JSON with response, session_id, timestamp
  - Integration: Lambda proxy to Conversational Agent

POST /designer
  - No authentication (POC)
  - CORS enabled
  - Request body: JSON with user_id, idea_description, image_config
  - Response: JSON with image_url, image_key, timestamp
  - Integration: Lambda proxy to Designer Agent

GET /costs
  - No authentication (POC)
  - CORS enabled
  - Query parameters: period (optional, default "current_month")
  - Response: JSON with cost breakdown by service
  - Integration: Lambda proxy to Cost Monitoring Lambda

GET /health
  - Simple health check endpoint
  - Returns: {"status": "healthy", "timestamp": "..."}
```

### 5. Cost Monitoring Lambda

**Purpose:** Query AWS Cost Explorer and return cost data for the frontend

**Runtime:** Node.js 20.x (TypeScript)

**Environment Variables:**
- `PROJECT_TAG_KEY`: "Project"
- `PROJECT_TAG_VALUE`: "dual-ai-agent-system"

**Handler Interface:**
```typescript
interface CostRequest {
  period?: 'current_month' | 'last_7_days' | 'last_30_days';
}

interface ServiceCost {
  service: string;
  amount: number;
  unit: string;
}

interface CostResponse {
  period: string;
  start_date: string;
  end_date: string;
  services: ServiceCost[];
  total: number;
  currency: string;
}

export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  // Handler implementation
};
```

**Key Functions:**
- `queryCostExplorer(startDate: string, endDate: string, tags: Record<string, string>)` - Query AWS Cost Explorer API
- `groupCostsByService(costData: any)` - Aggregate costs by AWS service
- `formatCostResponse(costs: any, period: string)` - Format response for frontend

### 6. Frontend Web Application

**Purpose:** Provide a simple web interface for interacting with agents and viewing costs

**Technology:** Static HTML/CSS/JavaScript (hosted on S3 + CloudFront)

**Pages:**

1. **Dashboard** (`/index.html`)
   - Cost overview widget
   - Quick links to agents
   - System health status

2. **Conversational Agent** (`/conversational.html`)
   - Chat interface
   - Message history display
   - Session management

3. **Designer Agent** (`/designer.html`)
   - Text input for idea descriptions
   - Image configuration options
   - Generated image gallery

4. **Cost Monitor** (`/costs.html`)
   - Real-time cost breakdown by service
   - Period selector (current month, last 7 days, last 30 days)
   - Cost trend visualization (simple chart)
   - Total cost display

**Frontend Architecture:**
```typescript
// Simple vanilla JavaScript/TypeScript
// No framework needed for POC

class ApiClient {
  constructor(private baseUrl: string) {}
  
  async sendMessage(userId: string, message: string): Promise<ConversationalResponse>
  async generateImage(userId: string, description: string): Promise<DesignerResponse>
  async getCosts(period?: string): Promise<CostResponse>
}

class CostMonitor {
  async fetchCosts(period: string): Promise<void>
  renderCostBreakdown(costs: CostResponse): void
  renderCostChart(costs: CostResponse): void
}
```

### 7. DynamoDB Table - Conversation History

**Purpose:** Store conversation history for memory-enabled interactions

**Table Design:**
```
Table Name: dual-agent-conversations
Partition Key: user_id (String)
Sort Key: timestamp (Number) - Unix timestamp in milliseconds

Attributes:
- user_id: String (PK)
- timestamp: Number (SK)
- session_id: String
- message_type: String ("user" | "assistant")
- message_content: String
- metadata: Map (optional - for notes, orders, etc.)

GSI: session-index
- Partition Key: session_id
- Sort Key: timestamp
- Purpose: Query all messages in a session

TTL: enabled on ttl_expiry attribute (30 days for POC)
```

**Access Patterns:**
1. Get recent conversation history for user: Query by user_id, limit 10, descending
2. Get all messages in session: Query GSI by session_id
3. Store new interaction: PutItem with current timestamp

### 8. S3 Bucket - Generated Images

**Purpose:** Store generated images with metadata

**Configuration:**
- Bucket name: `dual-agent-images-{account-id}-{region}`
- Versioning: Disabled (POC)
- Encryption: Disabled (POC - noted for production)
- Lifecycle policy: Delete objects after 30 days
- Public access: Blocked (use presigned URLs)

**Object Key Structure:**
```
{user_id}/{timestamp}-{uuid}.png

Example: user123/1704067200000-a1b2c3d4.png
```

**Object Metadata:**
- `user-id`: User identifier
- `idea-description`: Original text prompt
- `generation-timestamp`: ISO 8601 timestamp
- `model-id`: Bedrock model used

### 9. S3 Bucket - Frontend Static Website

**Purpose:** Host the frontend web application

**Configuration:**
- Bucket name: `dual-agent-frontend-{account-id}-{region}`
- Static website hosting: Enabled
- Index document: `index.html`
- Error document: `error.html`
- Versioning: Disabled (POC)
- Encryption: Disabled (POC)
- Public access: Enabled for website hosting (POC)

**Alternative (Recommended):** CloudFront distribution with S3 origin for better performance and HTTPS

**Files:**
```
/index.html          # Dashboard
/conversational.html # Chat interface
/designer.html       # Image generation interface
/costs.html          # Cost monitoring dashboard
/css/
  /styles.css        # Global styles
/js/
  /api-client.js     # API client
  /cost-monitor.js   # Cost monitoring logic
  /chat.js           # Chat interface logic
  /designer.js       # Designer interface logic
```

## Data Models

### Conversation Message

```typescript
interface ConversationMessage {
  user_id: string;
  timestamp: number;  // Unix timestamp in milliseconds
  session_id: string;
  message_type: 'user' | 'assistant';
  message_content: string;
  metadata?: Record<string, any>;  // For structured data like notes, orders
}
```

### Conversational Request

```typescript
interface ConversationalRequest {
  user_id: string;
  message: string;
  session_id?: string;  // Auto-generated if not provided
}
```

### Conversational Response

```typescript
interface ConversationalResponse {
  response: string;
  session_id: string;
  timestamp: string;  // ISO 8601 format
}
```

### Designer Request

```typescript
interface ImageConfig {
  width?: number;  // default 1024
  height?: number; // default 1024
  cfg_scale?: number; // default 7.0
  steps?: number; // default 50
}

interface DesignerRequest {
  user_id: string;
  idea_description: string;
  image_config?: ImageConfig;
}
```

### Designer Response

```typescript
interface DesignerResponse {
  image_url: string;  // Presigned S3 URL (1 hour expiration)
  image_key: string;  // S3 object key
  timestamp: string;  // ISO 8601 format
}
```

### Cost Response

```typescript
interface ServiceCost {
  service: string;
  amount: number;
  unit: string;
}

interface CostResponse {
  period: string;  // "current_month" | "last_7_days" | "last_30_days"
  start_date: string;  // ISO 8601 format
  end_date: string;  // ISO 8601 format
  services: ServiceCost[];
  total: number;
  currency: string;  // "USD"
}
```

### Error Response

```typescript
interface ErrorResponse {
  error: string;
  error_code: string;
  timestamp: string;
  trace_id?: string;  // X-Ray trace ID for debugging
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*


### Property 1: Conversation Round-Trip Persistence

*For any* user message sent to the Conversational Agent, the system should retrieve existing conversation history, process the message with context, generate a response, persist the complete interaction (user message + assistant response) to the Memory Store, and return a valid response structure.

**Validates: Requirements 1.1, 1.2, 1.3**

### Property 2: Structured Data Management

*For any* structured data operation request (notes, orders, tables), the Conversational Agent should correctly perform the requested CRUD operation (create, retrieve, update, delete) and return confirmation of the operation with the resulting data.

**Validates: Requirements 1.4, 1.5, 2.1**

### Property 3: Accurate Item Counting

*For any* list of items provided in context or data, the Conversational Agent should return a count that exactly matches the actual number of items present.

**Validates: Requirements 2.2**

### Property 4: Input Validation Rejection

*For any* invalid input (empty descriptions, malformed data, missing required fields), the system should reject the request and return a structured error response without processing.

**Validates: Requirements 2.3, 3.4**

### Property 5: Image Generation Response

*For any* valid idea description submitted to the Designer Agent, the system should generate an image, store it in S3, and return a response containing a valid presigned URL and image key.

**Validates: Requirements 3.1, 3.2**

### Property 6: Comprehensive Trace Logging

*For any* request to either agent, the Tracing System should create log entries containing: request payload with unique trace ID, all intermediate processing steps with timestamps, response payload linked to the trace ID, and metadata (agent type, user ID, timestamp, execution duration).

**Validates: Requirements 4.1, 4.2, 4.3, 4.5**

### Property 7: API Request Routing

*For any* HTTP request to an API Gateway endpoint, the request should be routed to the correct Lambda function (conversational or designer) based on the endpoint path.

**Validates: Requirements 7.4**

### Property 8: Structured Error Responses

*For any* error encountered during request processing, the system should return a structured error response containing error message, error code, timestamp, and appropriate HTTP status code (4xx for client errors, 5xx for server errors).

**Validates: Requirements 8.1**

### Property 9: Chronological Message Ordering

*For any* conversation history retrieval, messages should be returned in chronological order sorted by timestamp (oldest to newest or newest to oldest as specified).

**Validates: Requirements 9.2**

### Property 10: Message Metadata Completeness

*For any* message stored in the Memory Store, the stored record should include all required metadata: user_id, timestamp, session_id, message_type, and message_content.

**Validates: Requirements 9.1, 9.5**

### Property 11: Resource Identification

*For any* AWS resource created by the CDK Stack, the resource should have a name containing the project identifier and tags including Project, Environment, and ManagedBy.

**Validates: Requirements 11.4, 11.6**

## Error Handling

### Error Categories

**1. Client Errors (4xx)**
- Invalid input data (400 Bad Request)
- Missing required fields (400 Bad Request)
- Invalid user_id or session_id format (400 Bad Request)
- Description too short/empty for image generation (400 Bad Request)

**2. Server Errors (5xx)**
- Bedrock API failures (502 Bad Gateway)
- DynamoDB unavailable (503 Service Unavailable)
- S3 storage failures (503 Service Unavailable)
- Lambda timeout (504 Gateway Timeout)
- Unexpected exceptions (500 Internal Server Error)

### Error Response Format

All errors follow a consistent structure:

```typescript
{
  statusCode: number,  // HTTP status code
  body: JSON.stringify({
    error: string,  // Human-readable error message
    error_code: string,  // Machine-readable error code
    timestamp: string,  // ISO 8601 timestamp
    trace_id: string  // X-Ray trace ID for debugging
  })
}
```

### Error Handling Strategies

**Bedrock API Failures:**
- Retry with exponential backoff: 1s, 2s, 4s (max 3 attempts)
- Log each retry attempt with trace ID
- Return 502 Bad Gateway if all retries fail
- Include original error message in response

**DynamoDB Failures:**
- Retry transient errors (throttling, timeouts) up to 3 times
- Return 503 Service Unavailable for persistent failures
- Conversational Agent can still respond without history (degraded mode)
- Log warning when operating in degraded mode

**S3 Failures:**
- Retry upload failures up to 3 times
- Return 503 Service Unavailable if storage fails
- Clean up partial uploads on failure
- Log S3 error details for debugging

**Lambda Timeouts:**
- Set timeout to 30 seconds for conversational agent
- Set timeout to 60 seconds for designer agent (image generation takes longer)
- Return 504 Gateway Timeout with partial progress information
- Log timeout events with context for analysis

**Input Validation:**
- Validate all inputs before processing
- Return 400 Bad Request immediately for invalid inputs
- Include specific validation error in response
- No retries for validation errors

### Logging on Errors

Every error must be logged with:
- Full stack trace
- Request payload (sanitized)
- User context (user_id, session_id)
- X-Ray trace ID
- Error category and code
- Timestamp and execution duration

## Testing Strategy

### Dual Testing Approach

This system requires both unit tests and property-based tests for comprehensive coverage:

**Unit Tests** focus on:
- Specific examples of valid requests and responses
- Edge cases (empty strings, boundary values, special characters)
- Error conditions (service unavailable, timeouts, invalid inputs)
- Integration points between components
- CDK infrastructure synthesis (snapshot tests)

**Property-Based Tests** focus on:
- Universal properties that hold for all inputs
- Round-trip properties (store → retrieve, serialize → deserialize)
- Invariants (message ordering, metadata completeness)
- Input validation across wide range of generated inputs
- Comprehensive coverage through randomization (minimum 100 iterations per test)

### Property-Based Testing Configuration

**Framework:** fast-check (TypeScript) for Lambda functions

**Configuration:**
- Minimum 100 iterations per property test
- Each test tagged with: `Feature: dual-ai-agent-system, Property {N}: {property_text}`
- Custom arbitraries for domain objects (messages, requests, user_ids)
- Shrinking enabled to find minimal failing examples

**Example Test Structure:**
```typescript
import fc from 'fast-check';

describe('Feature: dual-ai-agent-system, Property 1: Conversation Round-Trip Persistence', () => {
  it('should store and retrieve any user message correctly', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 50 }),  // user_id
        fc.string({ minLength: 1, maxLength: 1000 }), // message
        fc.uuid(),  // session_id
        async (userId, message, sessionId) => {
          // Test implementation
        }
      ),
      { numRuns: 100 }
    );
  });
});
```

### Unit Testing Strategy

**Conversational Agent Tests:**
- Test valid conversation requests return proper responses
- Test conversation history retrieval with various limits
- Test note CRUD operations with specific examples
- Test order management with specific examples
- Test table generation with specific formats
- Test item counting with known lists
- Test error handling when DynamoDB unavailable
- Test error handling when Bedrock unavailable

**Designer Agent Tests:**
- Test valid image generation requests
- Test image storage to S3
- Test presigned URL generation
- Test error handling for invalid descriptions
- Test error handling when Bedrock unavailable
- Test error handling when S3 unavailable
- Test image configuration parameter validation

**API Gateway Integration Tests:**
- Test endpoint routing to correct Lambda
- Test CORS headers in responses
- Test error responses from Lambda propagate correctly
- Test request/response transformation

**DynamoDB Tests:**
- Test conversation storage and retrieval
- Test query by user_id
- Test query by session_id (GSI)
- Test TTL configuration
- Test message ordering

**CDK Infrastructure Tests:**
- Snapshot tests for synthesized CloudFormation
- Test all resources have required tags
- Test IAM policies grant necessary permissions
- Test Lambda environment variables configured
- Test API Gateway endpoints defined

### Integration Testing

**End-to-End Flows:**
1. Send conversational request → verify response → verify DynamoDB storage → verify CloudWatch logs
2. Send designer request → verify image generation → verify S3 storage → verify presigned URL works → verify CloudWatch logs
3. Send multiple messages in session → verify conversation history maintained → verify chronological ordering
4. Trigger errors → verify error responses → verify error logging

**Cost Monitoring Tests:**
- Deploy stack → run cost monitoring script → verify output format
- Verify script queries Cost Explorer API correctly
- Verify script filters by project tags

**Cleanup Tests:**
- Deploy stack → run cleanup script → verify all resources deleted
- Verify no orphaned resources remain
- Verify cleanup script reports success

### Testing Tools

- **Jest**: Test runner for TypeScript Lambda functions
- **fast-check**: Property-based testing framework for TypeScript
- **aws-sdk-client-mock**: Mock AWS SDK v3 clients for local testing
- **@aws-sdk/client-***: AWS SDK v3 for integration tests
- **aws-cdk-lib/assertions**: CDK infrastructure tests

### Test Coverage Goals

- Unit test coverage: >80% for Lambda function code
- Property test coverage: All 11 correctness properties implemented
- Integration test coverage: All critical paths (conversation flow, image generation, error handling)
- Infrastructure test coverage: All CDK resources validated

## Deployment and Operations

### Deployment Process

**Prerequisites:**
- AWS CLI configured with credentials
- Node.js 20+ (for CDK and Lambda functions)
- AWS CDK CLI installed (`npm install -g aws-cdk`)

**Deployment Steps:**
```bash
# 1. Install dependencies
cd infrastructure
npm install

cd ../lambda/conversational-agent
npm install

cd ../designer-agent
npm install

cd ../cost-monitoring
npm install

# 2. Build Lambda functions
cd ../conversational-agent
npm run build

cd ../designer-agent
npm run build

cd ../cost-monitoring
npm run build

# 3. Build frontend (optional - can deploy source directly)
cd ../../frontend
npm install
npm run build

# 4. Bootstrap CDK (first time only)
cd ../infrastructure
cdk bootstrap

# 5. Deploy stack
cdk deploy

# 6. Note outputs:
#    - API Gateway endpoint URL
#    - Frontend website URL (S3 or CloudFront)
#    - DynamoDB table name
#    - S3 bucket names
```

**Deployment Outputs:**
- API Gateway endpoint URL
- Frontend website URL
- DynamoDB table name
- S3 bucket names (images and frontend)
- CloudWatch log group names

### Cost Monitoring

**Frontend Access:**
```
# Access the cost monitoring dashboard
https://{frontend-url}/costs.html

# The dashboard will:
# - Automatically fetch current month costs on load
# - Display cost breakdown by service
# - Show total spending
# - Allow period selection (current month, last 7 days, last 30 days)
# - Refresh data on demand
```

**API Access:**
```bash
# Query costs via API directly
curl https://{api-gateway-url}/costs?period=current_month

# Response example:
{
  "period": "current_month",
  "start_date": "2024-01-01T00:00:00Z",
  "end_date": "2024-01-31T23:59:59Z",
  "services": [
    { "service": "Lambda", "amount": 2.34, "unit": "USD" },
    { "service": "DynamoDB", "amount": 0.45, "unit": "USD" },
    { "service": "S3", "amount": 0.12, "unit": "USD" },
    { "service": "Bedrock", "amount": 15.67, "unit": "USD" },
    { "service": "API Gateway", "amount": 0.23, "unit": "USD" },
    { "service": "CloudWatch", "amount": 0.89, "unit": "USD" }
  ],
  "total": 19.70,
  "currency": "USD"
}
```

**Cost Monitoring Features:**
- Real-time cost data from AWS Cost Explorer
- Filtered by project tags
- Grouped by service
- Multiple time period views
- Visual breakdown in frontend dashboard

### Cleanup Process

**Script Usage:**
```bash
# Run cleanup script
npm run cleanup
# or
node scripts/cleanup.js

# Script will:
# 1. Empty S3 buckets (required before deletion)
# 2. Run cdk destroy
# 3. Verify all resources deleted
# 4. Report any remaining resources
```

**Manual Cleanup (if script fails):**
```bash
# 1. Empty S3 buckets manually
aws s3 rm s3://dual-agent-images-{account-id}-{region} --recursive
aws s3 rm s3://dual-agent-frontend-{account-id}-{region} --recursive

# 2. Destroy CDK stack
cd infrastructure
cdk destroy

# 3. Verify resources deleted
aws resourcegroupstaggingapi get-resources \
  --tag-filters Key=Project,Values=dual-ai-agent-system
```

### Monitoring and Debugging

**CloudWatch Logs:**
- Conversational Agent: `/aws/lambda/dual-agent-conversational`
- Designer Agent: `/aws/lambda/dual-agent-designer`
- API Gateway: `/aws/apigateway/dual-agent-api`

**X-Ray Tracing:**
- View traces in AWS X-Ray console
- Filter by trace ID from error responses
- Analyze service map for bottlenecks

**Metrics to Monitor:**
- Lambda invocation count and duration
- Lambda error rate
- DynamoDB read/write capacity
- S3 storage size
- Bedrock API call count and latency

**Debugging Tips:**
1. Check CloudWatch Logs for error messages and stack traces
2. Use X-Ray trace ID from error response to find related logs
3. Verify IAM permissions if seeing access denied errors
4. Check Bedrock service quotas if seeing throttling
5. Verify DynamoDB table exists and has correct schema

### Security Considerations for Production

**Current POC Configuration:**
- ⚠️ No API authentication
- ⚠️ No encryption at rest for DynamoDB
- ⚠️ Broad IAM permissions
- ⚠️ Public subnet deployment
- ⚠️ No VPC configuration

**Production Hardening Checklist:**
- [ ] Add API Gateway authentication (API keys, Cognito, or IAM)
- [ ] Enable DynamoDB encryption at rest
- [ ] Enable S3 bucket encryption
- [ ] Implement least-privilege IAM roles
- [ ] Deploy Lambda functions in private subnets with VPC
- [ ] Add WAF rules to API Gateway
- [ ] Enable CloudTrail for audit logging
- [ ] Implement rate limiting on API endpoints
- [ ] Add input sanitization and validation
- [ ] Enable AWS Config for compliance monitoring
- [ ] Implement backup strategy for DynamoDB
- [ ] Add S3 bucket versioning and lifecycle policies
- [ ] Configure CloudWatch alarms for anomalies
- [ ] Implement secrets management for API keys (Secrets Manager)
- [ ] Add request/response validation in API Gateway

## Technology Stack Summary

**Infrastructure:**
- AWS CDK (TypeScript) - Infrastructure as Code
- AWS CloudFormation - Resource provisioning

**Compute:**
- AWS Lambda (Node.js 20.x) - Serverless functions

**AI Services:**
- Amazon Bedrock - AI model hosting
- Claude Sonnet 4.6 - Conversational AI (frontier performance for coding, agents, and professional work)
- Stable Image Ultra - Image generation (highest quality, photorealistic outputs for professional use)

**Storage:**
- Amazon DynamoDB - Conversation history
- Amazon S3 - Generated images and frontend hosting

**API:**
- Amazon API Gateway (REST API) - HTTP endpoints
- Amazon CloudFront (Optional) - CDN for frontend

**Observability:**
- Amazon CloudWatch Logs - Log aggregation
- AWS X-Ray - Distributed tracing
- AWS Cost Explorer - Cost monitoring

**Development:**
- Node.js 20.x - Lambda runtime
- TypeScript - Lambda and CDK development
- Jest - Unit testing
- fast-check - Property-based testing
- AWS SDK v3 - AWS service clients

## Project Structure

```
dual-ai-agent-system/
├── infrastructure/
│   ├── bin/
│   │   └── app.ts                 # CDK app entry point
│   ├── lib/
│   │   ├── dual-agent-stack.ts    # Main CDK stack
│   │   ├── conversational-construct.ts
│   │   ├── designer-construct.ts
│   │   ├── cost-monitoring-construct.ts
│   │   ├── frontend-construct.ts
│   │   └── observability-construct.ts
│   ├── test/
│   │   └── dual-agent-stack.test.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── cdk.json
├── lambda/
│   ├── conversational-agent/
│   │   ├── src/
│   │   │   ├── index.ts           # Lambda entry point
│   │   │   ├── conversation-service.ts
│   │   │   ├── memory-service.ts
│   │   │   ├── bedrock-service.ts
│   │   │   └── types.ts
│   │   ├── test/
│   │   │   ├── handler.test.ts
│   │   │   ├── conversation-service.test.ts
│   │   │   └── properties.test.ts  # Property-based tests
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── jest.config.js
│   ├── designer-agent/
│   │   ├── src/
│   │   │   ├── index.ts           # Lambda entry point
│   │   │   ├── image-service.ts
│   │   │   ├── bedrock-service.ts
│   │   │   ├── s3-service.ts
│   │   │   └── types.ts
│   │   ├── test/
│   │   │   ├── handler.test.ts
│   │   │   ├── image-service.test.ts
│   │   │   └── properties.test.ts  # Property-based tests
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── jest.config.js
│   └── cost-monitoring/
│       ├── src/
│       │   ├── index.ts           # Lambda entry point
│       │   ├── cost-explorer-service.ts
│       │   └── types.ts
│       ├── test/
│       │   ├── handler.test.ts
│       │   └── cost-explorer-service.test.ts
│       ├── package.json
│       ├── tsconfig.json
│       └── jest.config.js
├── frontend/
│   ├── public/
│   │   ├── index.html             # Dashboard
│   │   ├── conversational.html    # Chat interface
│   │   ├── designer.html          # Image generation interface
│   │   ├── costs.html             # Cost monitoring dashboard
│   │   └── error.html             # Error page
│   ├── src/
│   │   ├── css/
│   │   │   └── styles.css         # Global styles
│   │   ├── js/
│   │   │   ├── api-client.ts      # API client
│   │   │   ├── cost-monitor.ts    # Cost monitoring logic
│   │   │   ├── chat.ts            # Chat interface logic
│   │   │   ├── designer.ts        # Designer interface logic
│   │   │   └── types.ts           # Shared types
│   │   └── config.ts              # API endpoint configuration
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts             # Build configuration (optional)
├── scripts/
│   ├── cleanup.ts                 # Resource cleanup script
│   ├── package.json
│   └── tsconfig.json
├── .kiro/
│   └── specs/
│       └── dual-ai-agent-system/
│           ├── requirements.md
│           ├── design.md
│           └── tasks.md
└── README.md
```
