import { S3Client, PutObjectCommand, PutObjectCommandInput } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';

const client = new S3Client({ region: process.env.AWS_REGION || 'us-east-1' });

/**
 * Stores an image to S3 with metadata
 * Implements retry logic for S3 operations
 */
export async function storeImageToS3(
  imageData: Buffer,
  userId: string,
  ideaDescription: string,
  modelId: string,
  maxRetries: number = 3
): Promise<string> {
  const bucketName = process.env.IMAGE_BUCKET_NAME;
  
  if (!bucketName) {
    throw new Error('IMAGE_BUCKET_NAME environment variable is not set');
  }

  // Generate unique image key: {user_id}/{timestamp}-{uuid}.png
  const timestamp = Date.now();
  const uuid = uuidv4();
  const imageKey = `${userId}/${timestamp}-${uuid}.png`;

  const input: PutObjectCommandInput = {
    Bucket: bucketName,
    Key: imageKey,
    Body: imageData,
    ContentType: 'image/png',
    Metadata: {
      'user-id': userId,
      'idea-description': ideaDescription.substring(0, 1000), // Limit metadata size
      'generation-timestamp': new Date().toISOString(),
      'model-id': modelId,
    },
  };

  let lastError: Error | undefined;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      console.log(`S3 upload attempt ${attempt + 1}:`, {
        bucket: bucketName,
        key: imageKey,
        size: imageData.length,
      });

      const command = new PutObjectCommand(input);
      await client.send(command);

      console.log('Image uploaded successfully to S3:', {
        bucket: bucketName,
        key: imageKey,
        attempt: attempt + 1,
      });

      return imageKey;
    } catch (error) {
      lastError = error as Error;
      console.error(`S3 upload attempt ${attempt + 1} failed:`, {
        error: (error as Error).message,
        stack: (error as Error).stack,
      });

      // Don't retry on the last attempt
      if (attempt < maxRetries - 1) {
        // Exponential backoff: 1s, 2s, 4s
        const delayMs = Math.pow(2, attempt) * 1000;
        console.log(`Retrying in ${delayMs}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw new Error(`S3 upload failed after ${maxRetries} attempts: ${lastError?.message}`);
}

/**
 * Generates a presigned URL for accessing an S3 object
 * Default expiration: 1 hour (3600 seconds)
 */
export async function generatePresignedUrl(
  bucket: string,
  key: string,
  expiration: number = 3600
): Promise<string> {
  try {
    console.log('Generating presigned URL:', {
      bucket,
      key,
      expiration,
    });

    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    });

    const url = await getSignedUrl(client, command, { expiresIn: expiration });

    console.log('Presigned URL generated successfully:', {
      bucket,
      key,
      urlLength: url.length,
    });

    return url;
  } catch (error) {
    console.error('Failed to generate presigned URL:', {
      error: (error as Error).message,
      stack: (error as Error).stack,
    });
    throw new Error(`Failed to generate presigned URL: ${(error as Error).message}`);
  }
}
