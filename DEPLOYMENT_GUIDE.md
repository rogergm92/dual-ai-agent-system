# Deployment Guide - Chat History Feature

## Prerequisites
- AWS CLI configured with appropriate credentials
- AWS CDK CLI installed (`npm install -g aws-cdk`)
- Node.js 20+ installed

## Step-by-Step Deployment

### 1. Build All Components
```bash
# Build shared types
cd shared/types
npm run build
cd ../..

# Build conversational agent Lambda
cd lambda/conversational-agent
npm run build
cd ../..

# Build infrastructure
cd infrastructure
npm run build
```

### 2. Deploy Infrastructure
```bash
cd infrastructure
cdk deploy
```

This will:
- Update the Lambda function with the new GET endpoint handler
- Add GET method to the API Gateway `/conversational` resource
- Deploy all changes to AWS

### 3. Verify Deployment
After deployment completes, note the API Gateway URL from the outputs:
```
Outputs:
DualAgentStack.ApiEndpoint = https://xxxxxxxxxx.execute-api.us-east-1.amazonaws.com/prod/
```

### 4. Update Frontend Configuration
If the API URL has changed, update `frontend/public/conversational.html`:
```javascript
const API_BASE_URL = 'https://your-api-gateway-url/prod';
```

### 5. Deploy Frontend (if needed)
```bash
cd frontend
./deploy.sh  # or deploy.ps1 on Windows
```

## Testing the New Feature

### Test 1: Create Some History
1. Open the conversational agent interface
2. Send several messages to create conversation history
3. Note your user_id from localStorage (check browser console)

### Test 2: Load History via UI
1. Click the "Cargar Historial" button
2. Verify that previous messages are loaded and displayed
3. Check that messages appear in chronological order

### Test 3: API Direct Test
Test the API endpoint directly:
```bash
curl "https://your-api-url/prod/conversational?user_id=user_123&limit=10"
```

Expected response:
```json
{
  "messages": [...],
  "count": 10,
  "user_id": "user_123"
}
```

### Test 4: Session-Specific History
```bash
curl "https://your-api-url/prod/conversational?user_id=user_123&session_id=abc-def&limit=20"
```

## Rollback (if needed)

If you need to rollback the changes:

```bash
cd infrastructure
cdk deploy --previous-version
```

Or redeploy from a previous commit:
```bash
git checkout <previous-commit>
cd infrastructure
cdk deploy
```

## Monitoring

### CloudWatch Logs
Monitor Lambda execution:
```bash
aws logs tail /aws/lambda/dual-agent-conversational --follow
```

### API Gateway Metrics
Check API Gateway metrics in AWS Console:
- Request count
- Error rates
- Latency

### DynamoDB Metrics
Monitor DynamoDB table:
- Read capacity units
- Query latency
- Item count

## Troubleshooting

### Issue: "No history found"
- Verify messages exist in DynamoDB table
- Check that user_id matches
- Ensure messages haven't expired (30-day TTL)

### Issue: "CORS error"
- Verify API Gateway CORS configuration
- Check that GET method is properly configured
- Clear browser cache

### Issue: "Lambda timeout"
- Check CloudWatch logs for errors
- Verify DynamoDB GSI is properly configured
- Increase Lambda timeout if needed

### Issue: "Build errors"
- Run `npm install` in each directory
- Verify TypeScript version compatibility
- Check for missing dependencies

## Cost Considerations

The new feature adds minimal cost:
- **DynamoDB**: Read operations for history retrieval (~$0.25 per million reads)
- **Lambda**: Additional invocations for GET requests (~$0.20 per million requests)
- **API Gateway**: GET requests (~$3.50 per million requests)

Estimated additional cost: < $1/month for typical usage

## Security Notes

Current implementation is for POC/development:
- No authentication on API endpoints
- No rate limiting
- Public access allowed

For production deployment, implement:
- API Gateway authentication (API keys, Cognito, or IAM)
- Rate limiting and throttling
- Request validation
- Encryption at rest and in transit
- Audit logging
