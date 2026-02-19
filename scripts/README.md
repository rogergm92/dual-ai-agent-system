# Cleanup Script

This directory contains the cleanup script for the Dual AI Agent System.

## cleanup.js

Destroys all AWS resources created by the CDK stack to prevent ongoing costs.

### What it does

1. **Empties S3 Buckets**: Deletes all objects from the images and frontend buckets
2. **Destroys CDK Stack**: Executes `cdk destroy --force` to remove all infrastructure
3. **Verifies Deletion**: Uses AWS Resource Groups Tagging API to confirm all resources are deleted
4. **Reports Results**: Provides detailed output of the cleanup process and any remaining resources

### Prerequisites

- AWS CLI configured with valid credentials
- Node.js 20+ installed
- CDK CLI installed (`npm install -g aws-cdk`)
- Project dependencies installed (`npm install` in root directory)

### Usage

From the project root directory:

```bash
npm run cleanup
```

Or directly:

```bash
node scripts/cleanup.js
```

### What to expect

The script will:
- Display AWS account ID and region
- Find and empty all project S3 buckets
- Execute CDK destroy (this may take several minutes)
- Wait 5 seconds for resources to be fully deleted
- Verify all resources with project tags are removed
- Display a summary of the cleanup operation

### Exit codes

- `0`: Cleanup completed successfully, all resources deleted
- `1`: Cleanup completed with warnings (some resources may remain or verification failed)

### Troubleshooting

**If buckets fail to empty:**
- Check AWS credentials have S3 permissions
- Verify bucket names match the expected pattern
- Manually empty buckets via AWS Console if needed

**If CDK destroy fails:**
- Check CDK is installed: `cdk --version`
- Verify you're in the correct AWS account
- Try running `cdk destroy` manually from the `infrastructure` directory

**If resources remain after cleanup:**
- Wait a few minutes and run the script again (some resources take time to delete)
- Check the AWS Console for the specific resources listed
- Manually delete remaining resources if necessary

### Resource identification

The script identifies project resources using:
- Tag: `Project=dual-ai-agent-system`
- Bucket naming pattern: `dual-agent-{images|frontend}-{account-id}-{region}`

### Safety

The script uses `--force` flag with CDK destroy to skip confirmation prompts. This is appropriate for POC environments but should be used with caution in production.
