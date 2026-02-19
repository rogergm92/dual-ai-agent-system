import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { DesignerRequest, DesignerResponse, ErrorResponse, ImageConfig } from '@dual-agent/types';
import { invokeImageModel } from './bedrock-service';
import { storeImageToS3, generatePresignedUrl } from './s3-service';
import { v4 as uuidv4 } from 'uuid';

/**
 * Lambda handler for designer agent
 * Generates images from textual descriptions and stores them in S3
 */
export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  const traceId = event.headers['X-Amzn-Trace-Id'] || uuidv4();
  const timestamp = new Date().toISOString();

  console.log('Designer Agent Request:', {
    traceId,
    timestamp,
    requestId: event.requestContext.requestId,
    httpMethod: event.httpMethod,
  });

  // Handle OPTIONS request for CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token,X-Amz-User-Agent',
        'X-Trace-Id': traceId,
      },
      body: JSON.stringify({ message: 'OK' }),
    };
  }

  try {
    // Parse and validate request
    if (!event.body) {
      return createErrorResponse(400, 'MISSING_BODY', 'Request body is required', traceId);
    }

    let request: DesignerRequest;
    try {
      request = JSON.parse(event.body);
    } catch (error) {
      return createErrorResponse(400, 'INVALID_JSON', 'Invalid JSON in request body', traceId);
    }

    // Validate required fields
    if (!request.user_id || typeof request.user_id !== 'string' || request.user_id.trim() === '') {
      return createErrorResponse(400, 'INVALID_USER_ID', 'user_id is required and must be a non-empty string', traceId);
    }

    if (!request.idea_description || typeof request.idea_description !== 'string' || request.idea_description.trim() === '') {
      return createErrorResponse(400, 'INVALID_DESCRIPTION', 'idea_description is required and must be a non-empty string', traceId);
    }

    // Validate description meets minimum requirements
    if (!validateDescription(request.idea_description)) {
      return createErrorResponse(
        400,
        'DESCRIPTION_TOO_SHORT',
        'idea_description must be at least 10 characters long',
        traceId
      );
    }

    // Validate image configuration if provided
    if (request.image_config) {
      const validationError = validateImageConfig(request.image_config);
      if (validationError) {
        return createErrorResponse(400, 'INVALID_IMAGE_CONFIG', validationError, traceId);
      }
    }

    console.log('Processing image generation request:', {
      traceId,
      userId: request.user_id,
      descriptionLength: request.idea_description.length,
      imageConfig: request.image_config,
    });

    // Generate image using Bedrock
    let imageBuffer: Buffer;
    try {
      imageBuffer = await invokeImageModel(request.idea_description, request.image_config || {});
      console.log('Image generated successfully:', {
        traceId,
        imageSize: imageBuffer.length,
      });
    } catch (error) {
      console.error('Bedrock image generation failed:', {
        traceId,
        error: (error as Error).message,
      });
      return createErrorResponse(
        502,
        'BEDROCK_ERROR',
        `Failed to generate image: ${(error as Error).message}`,
        traceId
      );
    }

    // Store image to S3
    const modelId = process.env.BEDROCK_MODEL_ID || 'stability.stable-image-ultra-v1:0';
    let imageKey: string;
    try {
      imageKey = await storeImageToS3(
        imageBuffer,
        request.user_id,
        request.idea_description,
        modelId
      );
      console.log('Image stored to S3:', {
        traceId,
        imageKey,
      });
    } catch (error) {
      console.error('S3 storage failed:', {
        traceId,
        error: (error as Error).message,
      });
      return createErrorResponse(
        503,
        'S3_ERROR',
        `Failed to store image: ${(error as Error).message}`,
        traceId
      );
    }

    // Generate presigned URL
    const bucketName = process.env.IMAGE_BUCKET_NAME;
    if (!bucketName) {
      return createErrorResponse(
        500,
        'CONFIGURATION_ERROR',
        'IMAGE_BUCKET_NAME environment variable is not set',
        traceId
      );
    }

    let imageUrl: string;
    try {
      imageUrl = await generatePresignedUrl(bucketName, imageKey, 3600);
      console.log('Presigned URL generated:', {
        traceId,
        urlLength: imageUrl.length,
      });
    } catch (error) {
      console.error('Failed to generate presigned URL:', {
        traceId,
        error: (error as Error).message,
      });
      return createErrorResponse(
        500,
        'URL_GENERATION_ERROR',
        `Failed to generate image URL: ${(error as Error).message}`,
        traceId
      );
    }

    // Format response
    const designerResponse: DesignerResponse = {
      image_url: imageUrl,
      image_key: imageKey,
      timestamp: new Date().toISOString(),
    };

    console.log('Request completed successfully:', {
      traceId,
      duration: Date.now() - new Date(timestamp).getTime(),
    });

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
        'X-Trace-Id': traceId,
      },
      body: JSON.stringify(designerResponse),
    };
  } catch (error) {
    console.error('Unexpected error:', {
      traceId,
      error: (error as Error).message,
      stack: (error as Error).stack,
    });

    return createErrorResponse(
      500,
      'INTERNAL_ERROR',
      `An unexpected error occurred: ${(error as Error).message}`,
      traceId
    );
  }
};

/**
 * Validates that the description meets minimum requirements
 */
function validateDescription(description: string): boolean {
  return description.trim().length >= 10;
}

/**
 * Validates image configuration parameters
 */
function validateImageConfig(config: ImageConfig): string | null {
  if (config.width !== undefined) {
    if (typeof config.width !== 'number' || config.width < 256 || config.width > 2048) {
      return 'width must be a number between 256 and 2048';
    }
  }

  if (config.height !== undefined) {
    if (typeof config.height !== 'number' || config.height < 256 || config.height > 2048) {
      return 'height must be a number between 256 and 2048';
    }
  }

  if (config.cfg_scale !== undefined) {
    if (typeof config.cfg_scale !== 'number' || config.cfg_scale < 1 || config.cfg_scale > 20) {
      return 'cfg_scale must be a number between 1 and 20';
    }
  }

  if (config.steps !== undefined) {
    if (typeof config.steps !== 'number' || config.steps < 10 || config.steps > 150) {
      return 'steps must be a number between 10 and 150';
    }
  }

  return null;
}

/**
 * Creates a standardized error response
 */
function createErrorResponse(
  statusCode: number,
  errorCode: string,
  errorMessage: string,
  traceId: string
): APIGatewayProxyResult {
  const errorResponse: ErrorResponse = {
    error: errorMessage,
    error_code: errorCode,
    timestamp: new Date().toISOString(),
    trace_id: traceId,
  };

  console.error('Error response:', {
    statusCode,
    errorCode,
    errorMessage,
    traceId,
  });

  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token',
      'X-Trace-Id': traceId,
    },
    body: JSON.stringify(errorResponse),
  };
}
