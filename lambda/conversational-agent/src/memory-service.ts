import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  QueryCommand,
  PutCommand,
  QueryCommandInput,
  PutCommandInput,
} from '@aws-sdk/lib-dynamodb';
import { ConversationMessage } from '@dual-agent/types';

const client = new DynamoDBClient({ region: process.env.AWS_REGION || 'us-east-1' });
const docClient = DynamoDBDocumentClient.from(client);

const TABLE_NAME = process.env.CONVERSATION_TABLE_NAME || 'dual-agent-conversations';

/**
 * Retrieves conversation history for a user or session
 * Returns messages in chronological order (oldest to newest)
 */
export async function retrieveConversationHistory(
  userId: string,
  sessionId?: string,
  limit: number = 10
): Promise<ConversationMessage[]> {
  try {
    let queryInput: QueryCommandInput;

    if (sessionId) {
      // Query by session using GSI
      queryInput = {
        TableName: TABLE_NAME,
        IndexName: 'session-index',
        KeyConditionExpression: 'session_id = :sessionId',
        ExpressionAttributeValues: {
          ':sessionId': sessionId,
        },
        Limit: limit,
        ScanIndexForward: true, // Chronological order (oldest to newest)
      };
    } else {
      // Query by user_id
      queryInput = {
        TableName: TABLE_NAME,
        KeyConditionExpression: 'user_id = :userId',
        ExpressionAttributeValues: {
          ':userId': userId,
        },
        Limit: limit,
        ScanIndexForward: false, // Get most recent first
      };
    }

    const command = new QueryCommand(queryInput);
    const response = await docClient.send(command);

    if (!response.Items || response.Items.length === 0) {
      return [];
    }

    const messages = response.Items as ConversationMessage[];

    // If querying by user_id, reverse to get chronological order
    if (!sessionId) {
      messages.reverse();
    }

    return messages;
  } catch (error) {
    console.error('Error retrieving conversation history:', error);
    throw new Error(`Failed to retrieve conversation history: ${(error as Error).message}`);
  }
}

/**
 * Stores a user-assistant interaction in DynamoDB
 * Creates two records: one for user message, one for assistant response
 */
export async function storeInteraction(
  userId: string,
  sessionId: string,
  userMessage: string,
  assistantResponse: string,
  metadata?: Record<string, any>
): Promise<void> {
  const now = Date.now();
  const ttlExpiry = Math.floor(now / 1000) + 30 * 24 * 60 * 60; // 30 days from now

  try {
    // Store user message
    const userMessageItem: ConversationMessage = {
      user_id: userId,
      timestamp: now,
      session_id: sessionId,
      message_type: 'user',
      message_content: userMessage,
      metadata,
    };

    const userPutInput: PutCommandInput = {
      TableName: TABLE_NAME,
      Item: {
        ...userMessageItem,
        ttl_expiry: ttlExpiry,
      },
    };

    await docClient.send(new PutCommand(userPutInput));

    // Store assistant response (slightly later timestamp to maintain order)
    const assistantMessageItem: ConversationMessage = {
      user_id: userId,
      timestamp: now + 1,
      session_id: sessionId,
      message_type: 'assistant',
      message_content: assistantResponse,
      metadata,
    };

    const assistantPutInput: PutCommandInput = {
      TableName: TABLE_NAME,
      Item: {
        ...assistantMessageItem,
        ttl_expiry: ttlExpiry,
      },
    };

    await docClient.send(new PutCommand(assistantPutInput));
  } catch (error) {
    console.error('Error storing interaction:', error);
    throw new Error(`Failed to store interaction: ${(error as Error).message}`);
  }
}
