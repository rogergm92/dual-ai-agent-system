import {
  BedrockRuntimeClient,
  ConverseCommand,
  ConverseCommandInput,
  Message,
} from '@aws-sdk/client-bedrock-runtime';
import { ConversationMessage } from '@dual-agent/types';

const client = new BedrockRuntimeClient({ region: process.env.AWS_REGION || 'us-east-1' });

/**
 * Invokes model via Bedrock Converse API with conversation history
 * Implements retry logic with exponential backoff
 * Works with Claude, Nova, and other models
 */
export async function invokeModel(
  prompt: string,
  conversationHistory: ConversationMessage[] = [],
  maxRetries: number = 3
): Promise<string> {
  const modelId = process.env.BEDROCK_MODEL_ID || 'amazon.nova-pro-v1:0';

  // Format conversation history for Converse API
  const messages: Message[] = conversationHistory.map((msg) => ({
    role: msg.message_type === 'user' ? 'user' : 'assistant',
    content: [{ text: msg.message_content }],
  }));

  // Add current prompt
  messages.push({
    role: 'user',
    content: [{ text: prompt }],
  });

  const input: ConverseCommandInput = {
    modelId,
    messages,
    inferenceConfig: {
      maxTokens: 4096,
      temperature: 0.7,
    },
  };

  let lastError: Error | undefined;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const command = new ConverseCommand(input);
      const response = await client.send(command);

      if (!response.output?.message?.content || response.output.message.content.length === 0) {
        throw new Error('Empty response from Bedrock');
      }

      const textContent = response.output.message.content.find(c => c.text);
      if (!textContent?.text) {
        throw new Error('No text content in response');
      }

      return textContent.text;
    } catch (error) {
      lastError = error as Error;
      console.error(`Bedrock API attempt ${attempt + 1} failed:`, error);

      // Don't retry on the last attempt
      if (attempt < maxRetries - 1) {
        // Exponential backoff: 1s, 2s, 4s
        const delayMs = Math.pow(2, attempt) * 1000;
        console.log(`Retrying in ${delayMs}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw new Error(`Bedrock API failed after ${maxRetries} attempts: ${lastError?.message}`);
}
