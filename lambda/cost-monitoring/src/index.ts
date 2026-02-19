import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CostResponse, ServiceCost, ErrorResponse } from '@dual-agent/types';
import { queryCostExplorer, getDateRange } from './cost-explorer-service';
import { v4 as uuidv4 } from 'uuid';

/**
 * Lambda handler for cost monitoring
 * Queries AWS Cost Explorer and returns cost breakdown by service
 */
export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  const traceId = event.headers['X-Amzn-Trace-Id'] || uuidv4();
  const timestamp = new Date().toISOString();

  console.log('Cost Monitoring Request:', {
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
    // Parse query parameters
    const period = (event.queryStringParameters?.period as 'current_month' | 'last_7_days' | 'last_30_days') || 'current_month';

    // Validate period
    const validPeriods = ['current_month', 'last_7_days', 'last_30_days'];
    if (!validPeriods.includes(period)) {
      return createErrorResponse(
        400,
        'INVALID_PERIOD',
        `Invalid period. Must be one of: ${validPeriods.join(', ')}`,
        traceId
      );
    }

    console.log('Processing cost query:', {
      traceId,
      period,
    });

    // Get date range for period
    const { startDate, endDate } = getDateRange(period);

    console.log('Date range calculated:', {
      traceId,
      startDate,
      endDate,
    });

    // Get project tags from environment
    const projectTagKey = process.env.PROJECT_TAG_KEY || 'Project';
    const projectTagValue = process.env.PROJECT_TAG_VALUE || 'dual-ai-agent-system';

    const tags = {
      [projectTagKey]: projectTagValue,
    };

    // Query Cost Explorer
    let costData;
    try {
      costData = await queryCostExplorer(startDate, endDate, tags);
      console.log('Cost data retrieved:', {
        traceId,
        serviceCount: costData.services.length,
        total: costData.total,
      });
    } catch (error) {
      console.error('Cost Explorer query failed:', {
        traceId,
        error: (error as Error).message,
      });
      return createErrorResponse(
        503,
        'COST_EXPLORER_ERROR',
        `Failed to query costs: ${(error as Error).message}`,
        traceId
      );
    }

    // Format response
    const services: ServiceCost[] = costData.services.map(s => ({
      service: s.service,
      amount: s.amount,
      unit: 'USD',
    }));

    const costResponse: CostResponse = {
      period,
      start_date: startDate,
      end_date: endDate,
      services,
      total: costData.total,
      currency: 'USD',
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
      body: JSON.stringify(costResponse),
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
