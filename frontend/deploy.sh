#!/bin/bash

# Frontend deployment script for Dual AI Agent System
# This script builds and deploys the frontend to S3

set -e

echo "🚀 Starting frontend deployment..."

# Check if AWS CLI is installed
if ! command -v aws &> /dev/null; then
    echo "❌ Error: AWS CLI is not installed"
    echo "Please install AWS CLI: https://aws.amazon.com/cli/"
    exit 1
fi

# Get the S3 bucket name from CDK outputs
echo "📦 Getting S3 bucket name from CDK outputs..."
BUCKET_NAME=$(aws cloudformation describe-stacks \
    --stack-name DualAgentStack \
    --query "Stacks[0].Outputs[?OutputKey=='FrontendUrl'].OutputValue" \
    --output text 2>/dev/null | sed 's|http://||' | sed 's|.s3-website.*||')

if [ -z "$BUCKET_NAME" ]; then
    echo "❌ Error: Could not find frontend bucket name"
    echo "Make sure the CDK stack is deployed: cd infrastructure && cdk deploy"
    exit 1
fi

echo "✅ Found bucket: $BUCKET_NAME"

# Get API Gateway endpoint
echo "🔗 Getting API Gateway endpoint..."
API_ENDPOINT=$(aws cloudformation describe-stacks \
    --stack-name DualAgentStack \
    --query "Stacks[0].Outputs[?OutputKey=='ApiEndpoint'].OutputValue" \
    --output text 2>/dev/null)

if [ -z "$API_ENDPOINT" ]; then
    echo "❌ Error: Could not find API Gateway endpoint"
    exit 1
fi

echo "✅ Found API endpoint: $API_ENDPOINT"

# Create a config.js file with the API endpoint
echo "⚙️ Creating configuration file..."
mkdir -p public/js
cat > public/js/config.js << EOF
// Auto-generated configuration file
window.API_BASE_URL = '${API_ENDPOINT}';
EOF

# Upload all files to S3
echo "📤 Uploading files to S3..."

# Upload HTML files
aws s3 cp public/ s3://${BUCKET_NAME}/ --recursive --exclude "*" --include "*.html" --content-type "text/html"

# Upload CSS files
aws s3 cp src/css/ s3://${BUCKET_NAME}/src/css/ --recursive --content-type "text/css"

# Upload JS/TS files (browser will handle TypeScript via type="module")
aws s3 cp src/js/ s3://${BUCKET_NAME}/src/js/ --recursive --content-type "application/javascript"
aws s3 cp src/ s3://${BUCKET_NAME}/src/ --recursive --exclude "js/*" --exclude "css/*" --content-type "application/javascript"

# Upload config file
aws s3 cp public/js/config.js s3://${BUCKET_NAME}/js/config.js --content-type "application/javascript"

# Set bucket website configuration
echo "🌐 Configuring S3 website hosting..."
aws s3 website s3://${BUCKET_NAME}/ --index-document index.html --error-document error.html

# Get the website URL
WEBSITE_URL=$(aws cloudformation describe-stacks \
    --stack-name DualAgentStack \
    --query "Stacks[0].Outputs[?OutputKey=='FrontendUrl'].OutputValue" \
    --output text 2>/dev/null)

echo ""
echo "✅ Deployment complete!"
echo ""
echo "🌐 Frontend URL: $WEBSITE_URL"
echo "🔗 API Endpoint: $API_ENDPOINT"
echo ""
echo "📝 Next steps:"
echo "  1. Open the frontend URL in your browser"
echo "  2. Test the conversational agent"
echo "  3. Test the designer agent"
echo "  4. Check cost monitoring"
echo ""
