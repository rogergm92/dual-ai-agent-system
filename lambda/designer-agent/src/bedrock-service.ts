import {
  BedrockRuntimeClient,
  InvokeModelCommand,
  InvokeModelCommandInput,
} from '@aws-sdk/client-bedrock-runtime';
import { ImageConfig } from '@dual-agent/types';

const client = new BedrockRuntimeClient({ region: process.env.AWS_REGION || 'us-east-1' });

/**
 * Invokes Amazon Titan Image Generator via Bedrock to generate images
 * Implements retry logic with exponential backoff
 */
export async function invokeImageModel(
  prompt: string,
  config: ImageConfig = {},
  maxRetries: number = 3
): Promise<Buffer> {
  const modelId = process.env.BEDROCK_MODEL_ID || 'amazon.titan-image-generator-v2:0';

  // Apply defaults for image configuration
  const imageConfig = {
    width: config.width || 1024,
    height: config.height || 1024,
  };

  const payload = {
    taskType: 'TEXT_IMAGE',
    textToImageParams: {
      text: prompt,
    },
    imageGenerationConfig: {
      numberOfImages: 1,
      width: imageConfig.width,
      height: imageConfig.height,
      cfgScale: config.cfg_scale || 8.0,
      seed: 0,
    },
  };

  const input: InvokeModelCommandInput = {
    modelId,
    contentType: 'application/json',
    accept: 'application/json',
    body: JSON.stringify(payload),
  };

  let lastError: Error | undefined;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      console.log(`Bedrock image generation attempt ${attempt + 1}:`, {
        modelId,
        prompt: prompt.substring(0, 100),
        config: imageConfig,
      });

      const command = new InvokeModelCommand(input);
      const response = await client.send(command);

      if (!response.body) {
        throw new Error('Empty response from Bedrock');
      }

      const responseBody = JSON.parse(new TextDecoder().decode(response.body));
      
      if (!responseBody.images || !Array.isArray(responseBody.images) || responseBody.images.length === 0) {
        throw new Error('Invalid response format from Bedrock - no images returned');
      }

      // Decode base64 image data
      const imageBase64 = responseBody.images[0];
      const imageBuffer = Buffer.from(imageBase64, 'base64');

      console.log('Image generated successfully:', {
        imageSize: imageBuffer.length,
        attempt: attempt + 1,
      });

      return imageBuffer;
    } catch (error) {
      lastError = error as Error;
      console.error(`Bedrock image generation attempt ${attempt + 1} failed:`, {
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

  throw new Error(`Bedrock image generation failed after ${maxRetries} attempts: ${lastError?.message}`);
}
