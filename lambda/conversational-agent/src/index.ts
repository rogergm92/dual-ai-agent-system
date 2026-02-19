import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { ConversationalRequest, ConversationalResponse, ErrorResponse, ConversationMessage } from '@dual-agent/types';
import { invokeModel } from './bedrock-service';
import { retrieveConversationHistory, storeInteraction } from './memory-service';
import { v4 as uuidv4 } from 'uuid';

/**
 * Lambda handler for conversational agent
 * Processes user messages with conversation history and returns AI responses
 */
export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  const traceId = event.headers['X-Amzn-Trace-Id'] || uuidv4();
  const timestamp = new Date().toISOString();

  console.log('Conversational Agent Request:', {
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

  // Handle GET request for conversation history
  if (event.httpMethod === 'GET') {
    return handleGetHistory(event, traceId);
  }

  try {
    // Parse and validate request
    if (!event.body) {
      return createErrorResponse(400, 'MISSING_BODY', 'Request body is required', traceId);
    }

    let request: ConversationalRequest;
    try {
      request = JSON.parse(event.body);
    } catch (error) {
      return createErrorResponse(400, 'INVALID_JSON', 'Invalid JSON in request body', traceId);
    }

    // Validate required fields
    if (!request.user_id || typeof request.user_id !== 'string' || request.user_id.trim() === '') {
      return createErrorResponse(400, 'INVALID_USER_ID', 'user_id is required and must be a non-empty string', traceId);
    }

    if (!request.message || typeof request.message !== 'string' || request.message.trim() === '') {
      return createErrorResponse(400, 'INVALID_MESSAGE', 'message is required and must be a non-empty string', traceId);
    }

    // Generate session_id if not provided
    const sessionId = request.session_id || uuidv4();

    console.log('Processing request:', {
      traceId,
      userId: request.user_id,
      sessionId,
      messageLength: request.message.length,
    });

    // Retrieve conversation history
    let conversationHistory: ConversationMessage[];
    try {
      conversationHistory = await retrieveConversationHistory(request.user_id, sessionId, 10);
      console.log('Retrieved conversation history:', {
        traceId,
        historyLength: conversationHistory.length,
      });
    } catch (error) {
      console.error('Failed to retrieve conversation history:', {
        traceId,
        error: (error as Error).message,
      });
      // Continue without history (degraded mode)
      conversationHistory = [];
      console.warn('Operating in degraded mode without conversation history', { traceId });
    }

    // Invoke Bedrock model
    let response: string;
    try {
      response = await invokeModel(request.message, conversationHistory);
      console.log('Bedrock response received:', {
        traceId,
        responseLength: response.length,
      });
    } catch (error) {
      console.error('Bedrock invocation failed:', {
        traceId,
        error: (error as Error).message,
      });
      return createErrorResponse(
        502,
        'BEDROCK_ERROR',
        `Failed to generate response: ${(error as Error).message}`,
        traceId
      );
    }

    // Store interaction
    try {
      await storeInteraction(request.user_id, sessionId, request.message, response);
      console.log('Interaction stored successfully', { traceId });
    } catch (error) {
      console.error('Failed to store interaction:', {
        traceId,
        error: (error as Error).message,
      });
      // Don't fail the request if storage fails, just log the error
    }

    // Format response
    const conversationalResponse: ConversationalResponse = {
      response,
      session_id: sessionId,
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
      body: JSON.stringify(conversationalResponse),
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
 * Handles GET request for conversation history
 */
async function handleGetHistory(
  event: APIGatewayProxyEvent,
  traceId: string
): Promise<APIGatewayProxyResult> {
  try {
    const queryParams = event.queryStringParameters || {};
    const userId = queryParams.user_id;
    const sessionId = queryParams.session_id;
    const limit = queryParams.limit ? parseInt(queryParams.limit, 10) : 50;

    // Validate user_id
    if (!userId || typeof userId !== 'string' || userId.trim() === '') {
      return createErrorResponse(400, 'INVALID_USER_ID', 'user_id query parameter is required', traceId);
    }

    // Validate limit
    if (isNaN(limit) || limit < 1 || limit > 100) {
      return createErrorResponse(400, 'INVALID_LIMIT', 'limit must be between 1 and 100', traceId);
    }

    console.log('Retrieving conversation history:', {
      traceId,
      userId,
      sessionId,
      limit,
    });

    // Retrieve conversation history
    const history = await retrieveConversationHistory(userId, sessionId, limit);

    console.log('History retrieved successfully:', {
      traceId,
      messageCount: history.length,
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
      body: JSON.stringify({
        messages: history,
        count: history.length,
        user_id: userId,
        session_id: sessionId,
      }),
    };
  } catch (error) {
    console.error('Error retrieving history:', {
      traceId,
      error: (error as Error).message,
    });

    return createErrorResponse(
      500,
      'HISTORY_RETRIEVAL_ERROR',
      `Failed to retrieve conversation history: ${(error as Error).message}`,
      traceId
    );
  }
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
