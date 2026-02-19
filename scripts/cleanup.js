#!/usr/bin/env node

/**
 * Cleanup Script for Dual AI Agent System
 * 
 * This script performs the following operations:
 * 1. Empties S3 buckets (images and frontend)
 * 2. Executes cdk destroy command
 * 3. Verifies all resources are deleted using Resource Groups Tagging API
 * 4. Reports any remaining resources
 * 
 * Requirements: 11.1, 11.2, 11.3
 */

const { 
  S3Client, 
  ListObjectsV2Command, 
  DeleteObjectsCommand,
  ListBucketsCommand,
  GetBucketTaggingCommand
} = require('@aws-sdk/client-s3');
const { 
  ResourceGroupsTaggingAPIClient, 
  GetResourcesCommand 
} = require('@aws-sdk/client-resource-groups-tagging-api');
const { STSClient, GetCallerIdentityCommand } = require('@aws-sdk/client-sts');
const { execSync } = require('child_process');

// Project tags for resource identification
const PROJECT_TAG_KEY = 'Project';
const PROJECT_TAG_VALUE = 'dual-ai-agent-system';

// AWS clients
const s3Client = new S3Client({});
const taggingClient = new ResourceGroupsTaggingAPIClient({});
const stsClient = new STSClient({});

/**
 * Get AWS account ID and region
 */
async function getAwsContext() {
  try {
    const identity = await stsClient.send(new GetCallerIdentityCommand({}));
    const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-1';
    return {
      accountId: identity.Account,
      region: region
    };
  } catch (error) {
    console.error('Error getting AWS context:', error.message);
    throw error;
  }
}

/**
 * Empty an S3 bucket by deleting all objects
 */
async function emptyBucket(bucketName) {
  console.log(`\nEmptying S3 bucket: ${bucketName}`);
  
  try {
    let continuationToken = undefined;
    let totalDeleted = 0;

    do {
      // List objects in the bucket
      const listCommand = new ListObjectsV2Command({
        Bucket: bucketName,
        ContinuationToken: continuationToken,
      });

      const listResponse = await s3Client.send(listCommand);

      if (listResponse.Contents && listResponse.Contents.length > 0) {
        // Delete objects in batches
        const deleteCommand = new DeleteObjectsCommand({
          Bucket: bucketName,
          Delete: {
            Objects: listResponse.Contents.map(obj => ({ Key: obj.Key })),
            Quiet: true,
          },
        });

        await s3Client.send(deleteCommand);
        totalDeleted += listResponse.Contents.length;
        console.log(`  Deleted ${listResponse.Contents.length} objects (total: ${totalDeleted})`);
      }

      continuationToken = listResponse.NextContinuationToken;
    } while (continuationToken);

    if (totalDeleted === 0) {
      console.log(`  Bucket ${bucketName} is already empty`);
    } else {
      console.log(`  Successfully emptied bucket ${bucketName} (${totalDeleted} objects deleted)`);
    }

    return true;
  } catch (error) {
    if (error.name === 'NoSuchBucket') {
      console.log(`  Bucket ${bucketName} does not exist (already deleted)`);
      return true;
    }
    console.error(`  Error emptying bucket ${bucketName}:`, error.message);
    return false;
  }
}

/**
 * Find project S3 buckets by tags
 */
async function findProjectBuckets(accountId, region) {
  console.log('\nFinding project S3 buckets...');
  const projectBuckets = [];

  try {
    // List all buckets
    const listBucketsResponse = await s3Client.send(new ListBucketsCommand({}));
    
    if (!listBucketsResponse.Buckets) {
      console.log('  No buckets found in account');
      return projectBuckets;
    }

    // Check each bucket for project tags
    for (const bucket of listBucketsResponse.Buckets) {
      try {
        const taggingResponse = await s3Client.send(
          new GetBucketTaggingCommand({ Bucket: bucket.Name })
        );

        if (taggingResponse.TagSet) {
          const hasProjectTag = taggingResponse.TagSet.some(
            tag => tag.Key === PROJECT_TAG_KEY && tag.Value === PROJECT_TAG_VALUE
          );

          if (hasProjectTag) {
            projectBuckets.push(bucket.Name);
            console.log(`  Found project bucket: ${bucket.Name}`);
          }
        }
      } catch (error) {
        // Bucket might not have tags or might not be accessible
        if (error.name !== 'NoSuchTagSet') {
          // Silently skip buckets we can't access
        }
      }
    }

    // Also add expected bucket names based on naming convention
    const expectedBuckets = [
      `dual-agent-images-${accountId}-${region}`,
      `dual-agent-frontend-${accountId}-${region}`
    ];

    for (const bucketName of expectedBuckets) {
      if (!projectBuckets.includes(bucketName)) {
        projectBuckets.push(bucketName);
        console.log(`  Added expected bucket: ${bucketName}`);
      }
    }

    return projectBuckets;
  } catch (error) {
    console.error('  Error finding project buckets:', error.message);
    return projectBuckets;
  }
}

/**
 * Execute CDK destroy command
 */
function destroyCdkStack() {
  console.log('\nExecuting CDK destroy...');
  
  try {
    // Change to infrastructure directory
    process.chdir('./infrastructure');
    
    // Execute cdk destroy with --force flag to skip confirmation
    console.log('  Running: cdk destroy --force');
    const output = execSync('cdk destroy --force', {
      encoding: 'utf-8',
      stdio: 'inherit',
    });

    console.log('  CDK destroy completed successfully');
    
    // Change back to root directory
    process.chdir('..');
    
    return true;
  } catch (error) {
    console.error('  Error executing cdk destroy:', error.message);
    
    // Try to change back to root directory
    try {
      process.chdir('..');
    } catch (e) {
      // Ignore
    }
    
    return false;
  }
}

/**
 * Verify all resources are deleted using Resource Groups Tagging API
 */
async function verifyResourcesDeletion() {
  console.log('\nVerifying resource deletion...');
  
  try {
    const command = new GetResourcesCommand({
      TagFilters: [
        {
          Key: PROJECT_TAG_KEY,
          Values: [PROJECT_TAG_VALUE],
        },
      ],
    });

    const response = await taggingClient.send(command);

    if (!response.ResourceTagMappingList || response.ResourceTagMappingList.length === 0) {
      console.log('  ✓ All resources successfully deleted');
      return { success: true, remainingResources: [] };
    }

    console.log(`  ⚠ Found ${response.ResourceTagMappingList.length} remaining resources:`);
    
    const remainingResources = response.ResourceTagMappingList.map(resource => {
      const arn = resource.ResourceARN;
      const resourceType = extractResourceType(arn);
      console.log(`    - ${resourceType}: ${arn}`);
      return { arn, type: resourceType };
    });

    return { success: false, remainingResources };
  } catch (error) {
    console.error('  Error verifying resource deletion:', error.message);
    return { success: false, remainingResources: [], error: error.message };
  }
}

/**
 * Extract resource type from ARN
 */
function extractResourceType(arn) {
  const parts = arn.split(':');
  if (parts.length >= 3) {
    const service = parts[2];
    const resourcePart = parts.slice(5).join(':');
    return `${service}/${resourcePart.split('/')[0]}`;
  }
  return 'unknown';
}

/**
 * Main cleanup function
 */
async function main() {
  console.log('='.repeat(60));
  console.log('Dual AI Agent System - Cleanup Script');
  console.log('='.repeat(60));

  let exitCode = 0;

  try {
    // Get AWS context
    const { accountId, region } = await getAwsContext();
    console.log(`\nAWS Account: ${accountId}`);
    console.log(`AWS Region: ${region}`);

    // Step 1: Find and empty S3 buckets
    console.log('\n' + '-'.repeat(60));
    console.log('Step 1: Empty S3 Buckets');
    console.log('-'.repeat(60));

    const buckets = await findProjectBuckets(accountId, region);
    
    if (buckets.length === 0) {
      console.log('No project buckets found to empty');
    } else {
      for (const bucketName of buckets) {
        const success = await emptyBucket(bucketName);
        if (!success) {
          console.warn(`Warning: Failed to empty bucket ${bucketName}`);
        }
      }
    }

    // Step 2: Execute CDK destroy
    console.log('\n' + '-'.repeat(60));
    console.log('Step 2: Destroy CDK Stack');
    console.log('-'.repeat(60));

    const destroySuccess = destroyCdkStack();
    if (!destroySuccess) {
      console.error('Warning: CDK destroy encountered errors');
      exitCode = 1;
    }

    // Wait a few seconds for resources to be fully deleted
    console.log('\nWaiting 5 seconds for resources to be fully deleted...');
    await new Promise(resolve => setTimeout(resolve, 5000));

    // Step 3: Verify resource deletion
    console.log('\n' + '-'.repeat(60));
    console.log('Step 3: Verify Resource Deletion');
    console.log('-'.repeat(60));

    const verification = await verifyResourcesDeletion();
    
    if (!verification.success) {
      if (verification.remainingResources && verification.remainingResources.length > 0) {
        console.log('\n⚠ Cleanup completed with warnings:');
        console.log(`  ${verification.remainingResources.length} resources still exist`);
        console.log('  These resources may take additional time to delete or require manual cleanup');
        exitCode = 1;
      } else if (verification.error) {
        console.log('\n⚠ Could not verify resource deletion');
        console.log('  Please check AWS console manually');
        exitCode = 1;
      }
    }

    // Final summary
    console.log('\n' + '='.repeat(60));
    if (exitCode === 0) {
      console.log('✓ Cleanup completed successfully');
      console.log('  All resources have been deleted');
    } else {
      console.log('⚠ Cleanup completed with warnings');
      console.log('  Please review the output above for details');
    }
    console.log('='.repeat(60));

  } catch (error) {
    console.error('\n✗ Cleanup failed with error:');
    console.error(`  ${error.message}`);
    console.error('\nStack trace:');
    console.error(error.stack);
    exitCode = 1;
  }

  process.exit(exitCode);
}

// Run the cleanup script
main();
