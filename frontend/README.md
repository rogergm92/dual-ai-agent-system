# Dual AI Agent System - Frontend

This is the frontend web application for the Dual AI Agent System. It provides user interfaces for:

- **Dashboard**: System overview with health status and cost summary
- **Conversational Agent**: Chat interface with memory-enabled AI assistant
- **Designer Agent**: Image generation from text descriptions
- **Cost Monitoring**: Real-time AWS cost tracking and visualization

## Technology Stack

- **Pure HTML/CSS/JavaScript**: No framework dependencies for simplicity
- **TypeScript**: Type-safe code with ES modules
- **S3 Static Website Hosting**: Simple, cost-effective hosting

## Project Structure

```
frontend/
├── public/                    # Static HTML pages
│   ├── index.html            # Dashboard
│   ├── conversational.html   # Chat interface
│   ├── designer.html         # Image generation
│   ├── costs.html            # Cost monitoring
│   └── error.html            # Error page
├── src/
│   ├── css/
│   │   └── styles.css        # Global styles
│   ├── js/
│   │   ├── api-client.ts     # API client module
│   │   ├── chat.ts           # Chat interface logic
│   │   ├── designer.ts       # Designer interface logic
│   │   ├── cost-monitor.ts   # Cost monitoring logic
│   │   └── types.ts          # TypeScript types
│   └── config.ts             # API configuration
├── deploy.sh                 # Deployment script (Linux/Mac)
├── deploy.ps1                # Deployment script (Windows)
└── package.json

```

## Local Development

1. **Open HTML files directly in browser**:
   ```bash
   # Just open the files in your browser
   open public/index.html
   ```

2. **Configure API endpoint**:
   - Edit `src/config.ts` to point to your API Gateway endpoint
   - Or set `window.API_BASE_URL` in browser console

3. **Test locally**:
   - The frontend uses ES modules with TypeScript
   - Modern browsers support TypeScript via `type="module"`
   - No build step required for development

## Deployment to S3

### Prerequisites

- AWS CLI installed and configured
- CDK stack deployed (`cd infrastructure && cdk deploy`)

### Deploy (Linux/Mac)

```bash
cd frontend
npm run deploy
```

### Deploy (Windows)

```powershell
cd frontend
npm run deploy:windows
```

The deployment script will:
1. Get the S3 bucket name from CDK outputs
2. Get the API Gateway endpoint URL
3. Create a configuration file with the API endpoint
4. Upload all files to S3
5. Configure S3 website hosting
6. Display the frontend URL

## Features

### Dashboard (index.html)
- System health check
- Cost overview widget
- Quick navigation to all agents
- Quick start guide

### Conversational Agent (conversational.html)
- Real-time chat interface
- Message history with timestamps
- Session management
- Local storage for conversation persistence
- Support for notes, orders, tables, and counting

### Designer Agent (designer.html)
- Text-to-image generation
- Configurable image parameters (width, height, CFG scale, steps)
- Image gallery with history
- Local storage for generated images
- Full-size image viewing

### Cost Monitoring (costs.html)
- Real-time cost data from AWS Cost Explorer
- Multiple time period views (current month, last 7 days, last 30 days)
- Cost breakdown by service
- Visual bar chart
- Cost optimization tips

## API Integration

The frontend communicates with the backend via API Gateway:

- `POST /conversational` - Send messages to conversational agent
- `POST /designer` - Generate images
- `GET /costs?period={period}` - Get cost data
- `GET /health` - Health check

All API calls include:
- Error handling with user-friendly messages
- Loading states
- Retry logic for transient failures
- Structured error responses

## Browser Compatibility

- Modern browsers with ES6+ support
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## Configuration

### API Endpoint

The API endpoint is configured in `src/config.ts`:

```typescript
export const API_BASE_URL = window.API_BASE_URL || 'http://localhost:3000';
```

During deployment, the script creates a `config.js` file that sets `window.API_BASE_URL` to the actual API Gateway endpoint.

### User ID

Each user is assigned a unique ID stored in localStorage:
- Generated on first visit
- Persists across sessions
- Used for all API calls

## Security Considerations (POC)

⚠️ **This is a POC configuration with simplified security:**

- No authentication required
- Public S3 bucket for static hosting
- CORS enabled for all origins
- User IDs stored in localStorage (not secure)

**For production, implement:**
- API Gateway authentication (Cognito, API keys)
- CloudFront with HTTPS
- Proper user authentication
- Secure session management
- Input sanitization

## Troubleshooting

### API calls failing
- Check that CDK stack is deployed
- Verify API endpoint in browser console: `console.log(window.API_BASE_URL)`
- Check browser network tab for error details
- Verify CORS configuration in API Gateway

### Images not loading
- Check S3 bucket permissions
- Verify presigned URLs are not expired (1 hour expiration)
- Check browser console for errors

### Cost data not showing
- Verify Cost Explorer permissions for Lambda
- Check that resources have correct tags
- Note: Cost data may have 24-hour delay

## Cleanup

To remove all resources and avoid ongoing costs:

```bash
cd infrastructure
npm run cleanup
```

This will:
1. Empty S3 buckets
2. Destroy CDK stack
3. Verify all resources deleted
