# API Documentation

## Base URL
```
https://{api-gateway-url}/prod
```

## Endpoints

### Conversational Agent

#### Send Message
Send a message to the conversational agent and receive a response.

**Endpoint:** `POST /conversational`

**Request Body:**
```json
{
  "user_id": "string (required)",
  "message": "string (required)",
  "session_id": "string (optional)"
}
```

**Response:**
```json
{
  "response": "string",
  "session_id": "string",
  "timestamp": "ISO 8601 timestamp"
}
```

#### Get Conversation History
Retrieve conversation history for a user or session.

**Endpoint:** `GET /conversational`

**Query Parameters:**
- `user_id` (required): User identifier
- `session_id` (optional): Session identifier to filter by specific session
- `limit` (optional): Number of messages to retrieve (1-100, default: 50)

**Response:**
```json
{
  "messages": [
    {
      "user_id": "string",
      "timestamp": "number",
      "session_id": "string",
      "message_type": "user | assistant",
      "message_content": "string",
      "metadata": {}
    }
  ],
  "count": "number",
  "user_id": "string",
  "session_id": "string (optional)"
}
```

**Example:**
```bash
GET /conversational?user_id=user_123&session_id=abc-def-ghi&limit=20
```

### Designer Agent

#### Generate Image
Generate an image from a text description.

**Endpoint:** `POST /designer`

**Request Body:**
```json
{
  "user_id": "string (required)",
  "idea_description": "string (required)",
  "image_config": {
    "width": "number (optional, default: 1024)",
    "height": "number (optional, default: 1024)",
    "cfg_scale": "number (optional, default: 7.0)",
    "steps": "number (optional, default: 50)"
  }
}
```

**Response:**
```json
{
  "image_url": "string (presigned S3 URL)",
  "image_key": "string",
  "timestamp": "ISO 8601 timestamp"
}
```

### Cost Monitoring

#### Get Cost Data
Retrieve AWS cost data for the project.

**Endpoint:** `GET /costs`

**Query Parameters:**
- `period` (optional): `current_month` | `last_7_days` | `last_30_days` (default: `current_month`)

**Response:**
```json
{
  "period": "string",
  "start_date": "string",
  "end_date": "string",
  "services": [
    {
      "service": "string",
      "amount": "number",
      "unit": "string"
    }
  ],
  "total": "number",
  "currency": "string"
}
```

### Health Check

#### Check API Health
Simple health check endpoint.

**Endpoint:** `GET /health`

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "string"
}
```

## Error Responses

All endpoints return standardized error responses:

```json
{
  "error": "string",
  "error_code": "string",
  "timestamp": "ISO 8601 timestamp",
  "trace_id": "string (optional)"
}
```

**Common Error Codes:**
- `MISSING_BODY`: Request body is required
- `INVALID_JSON`: Invalid JSON in request body
- `INVALID_USER_ID`: user_id is required and must be a non-empty string
- `INVALID_MESSAGE`: message is required and must be a non-empty string
- `BEDROCK_ERROR`: Failed to generate response from Bedrock
- `HISTORY_RETRIEVAL_ERROR`: Failed to retrieve conversation history
- `INTERNAL_ERROR`: An unexpected error occurred

## CORS

All endpoints support CORS with the following configuration:
- Allowed Origins: `*` (all origins)
- Allowed Methods: `GET, POST, PUT, DELETE, OPTIONS`
- Allowed Headers: `Content-Type, X-Amz-Date, Authorization, X-Api-Key, X-Amz-Security-Token, X-Amz-User-Agent`

## Data Retention

- **Conversation History**: Messages are stored in DynamoDB with a 30-day TTL (Time To Live)
- **Generated Images**: Images are stored in S3 with a 30-day lifecycle policy
