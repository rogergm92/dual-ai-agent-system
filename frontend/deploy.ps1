# Frontend deployment script for Dual AI Agent System (PowerShell)
# This script builds and deploys the frontend to S3

$ErrorActionPreference = "Stop"

Write-Host "🚀 Starting frontend deployment..." -ForegroundColor Green

# Check if AWS CLI is installed
if (-not (Get-Command aws -ErrorAction SilentlyContinue)) {
    Write-Host "❌ Error: AWS CLI is not installed" -ForegroundColor Red
    Write-Host "Please install AWS CLI: https://aws.amazon.com/cli/"
    exit 1
}

# Get the S3 bucket name from CDK outputs
Write-Host "📦 Getting S3 bucket name from CDK outputs..." -ForegroundColor Cyan
try {
    $frontendUrl = aws cloudformation describe-stacks `
        --stack-name DualAgentStack `
        --query "Stacks[0].Outputs[?OutputKey=='FrontendUrl'].OutputValue" `
        --output text 2>$null
    
    $BUCKET_NAME = $frontendUrl -replace 'http://', '' -replace '\.s3-website.*', ''
} catch {
    $BUCKET_NAME = $null
}

if ([string]::IsNullOrEmpty($BUCKET_NAME)) {
    Write-Host "Could not find frontend bucket name" -ForegroundColor Red
    Write-Host "Make sure the CDK stack is deployed: cd infrastructure; cdk deploy"
    exit 1
}

Write-Host "✅ Found bucket: $BUCKET_NAME" -ForegroundColor Green

# Get API Gateway endpoint
Write-Host "🔗 Getting API Gateway endpoint..." -ForegroundColor Cyan
try {
    $API_ENDPOINT = aws cloudformation describe-stacks `
        --stack-name DualAgentStack `
        --query "Stacks[0].Outputs[?OutputKey=='ApiEndpoint'].OutputValue" `
        --output text 2>$null
} catch {
    $API_ENDPOINT = $null
}

if ([string]::IsNullOrEmpty($API_ENDPOINT)) {
    Write-Host "❌ Error: Could not find API Gateway endpoint" -ForegroundColor Red
    exit 1
}

Write-Host "✅ Found API endpoint: $API_ENDPOINT" -ForegroundColor Green

# Create a config.js file with the API endpoint
Write-Host "⚙️ Creating configuration file..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path "public/js" | Out-Null
@"
// Auto-generated configuration file
window.API_BASE_URL = '$API_ENDPOINT';
"@ | Out-File -FilePath "public/js/config.js" -Encoding UTF8

# Upload all files to S3
Write-Host "📤 Uploading files to S3..." -ForegroundColor Cyan

# Upload HTML files
aws s3 cp public/ s3://${BUCKET_NAME}/ --recursive --exclude "*" --include "*.html" --content-type "text/html"

# Upload CSS files
aws s3 cp src/css/ s3://${BUCKET_NAME}/src/css/ --recursive --content-type "text/css"

# Upload JS/TS files
aws s3 cp src/js/ s3://${BUCKET_NAME}/src/js/ --recursive --content-type "application/javascript"
aws s3 cp src/ s3://${BUCKET_NAME}/src/ --recursive --exclude "js/*" --exclude "css/*" --content-type "application/javascript"

# Upload config file
aws s3 cp public/js/config.js s3://${BUCKET_NAME}/js/config.js --content-type "application/javascript"

# Set bucket website configuration
Write-Host "🌐 Configuring S3 website hosting..." -ForegroundColor Cyan
aws s3 website s3://${BUCKET_NAME}/ --index-document index.html --error-document error.html

# Get the website URL
$WEBSITE_URL = aws cloudformation describe-stacks `
    --stack-name DualAgentStack `
    --query "Stacks[0].Outputs[?OutputKey=='FrontendUrl'].OutputValue" `
    --output text 2>$null

Write-Host ""
Write-Host "✅ Deployment complete!" -ForegroundColor Green
Write-Host ""
Write-Host "🌐 Frontend URL: $WEBSITE_URL" -ForegroundColor Cyan
Write-Host "🔗 API Endpoint: $API_ENDPOINT" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "  1. Open the frontend URL in your browser"
Write-Host "  2. Test the conversational agent"
Write-Host "  3. Test the designer agent"
Write-Host "  4. Check cost monitoring"
Write-Host ""
