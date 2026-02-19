// API client module for interacting with backend services

import { API_ENDPOINTS } from '../config';
import type {
  ConversationalRequest,
  ConversationalResponse,
  DesignerRequest,
  DesignerResponse,
  CostResponse,
  ErrorResponse,
} from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public errorCode?: string,
    public traceId?: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class ApiClient {
  /**
   * Send a message to the conversational agent
   */
  async sendMessage(
    userId: string,
    message: string,
    sessionId?: string
  ): Promise<ConversationalResponse> {
    try {
      const request: ConversationalRequest = {
        user_id: userId,
        message,
        session_id: sessionId,
      };

      const response = await fetch(API_ENDPOINTS.conversational, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data: ConversationalResponse = await response.json();
      return data;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError(
        'Failed to send message. Please check your connection and try again.',
        0
      );
    }
  }

  /**
   * Generate an image from a text description
   */
  async generateImage(
    userId: string,
    ideaDescription: string,
    imageConfig?: {
      width?: number;
      height?: number;
      cfg_scale?: number;
      steps?: number;
    }
  ): Promise<DesignerResponse> {
    try {
      const request: DesignerRequest = {
        user_id: userId,
        idea_description: ideaDescription,
        image_config: imageConfig,
      };

      const response = await fetch(API_ENDPOINTS.designer, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data: DesignerResponse = await response.json();
      return data;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError(
        'Failed to generate image. Please check your connection and try again.',
        0
      );
    }
  }

  /**
   * Get cost data for the specified period
   */
  async getCosts(
    period: 'current_month' | 'last_7_days' | 'last_30_days' = 'current_month'
  ): Promise<CostResponse> {
    try {
      const url = `${API_ENDPOINTS.costs}?period=${period}`;
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data: CostResponse = await response.json();
      return data;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError(
        'Failed to fetch cost data. Please check your connection and try again.',
        0
      );
    }
  }

  /**
   * Check system health
   */
  async checkHealth(): Promise<{ status: string; timestamp: string }> {
    try {
      const response = await fetch(API_ENDPOINTS.health, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new ApiError('Health check failed', response.status);
      }

      return await response.json();
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError('Failed to check system health', 0);
    }
  }

  /**
   * Handle error responses from the API
   */
  private async handleErrorResponse(response: Response): Promise<never> {
    let errorMessage = 'An unexpected error occurred';
    let errorCode = 'UNKNOWN_ERROR';
    let traceId: string | undefined;

    try {
      const errorData: ErrorResponse = await response.json();
      errorMessage = errorData.error || errorMessage;
      errorCode = errorData.error_code || errorCode;
      traceId = errorData.trace_id;
    } catch {
      // If we can't parse the error response, use default message
      errorMessage = `Request failed with status ${response.status}`;
    }

    // Provide user-friendly error messages based on status code
    if (response.status === 400) {
      errorMessage = `Invalid request: ${errorMessage}`;
    } else if (response.status === 404) {
      errorMessage = 'Service not found. Please check your configuration.';
    } else if (response.status === 500) {
      errorMessage = 'Server error. Please try again later.';
    } else if (response.status === 502) {
      errorMessage = 'Service temporarily unavailable. Please try again.';
    } else if (response.status === 503) {
      errorMessage = 'Service is currently unavailable. Please try again later.';
    } else if (response.status === 504) {
      errorMessage = 'Request timed out. Please try again.';
    }

    throw new ApiError(errorMessage, response.status, errorCode, traceId);
  }
}

// Export a singleton instance
export const apiClient = new ApiClient();
