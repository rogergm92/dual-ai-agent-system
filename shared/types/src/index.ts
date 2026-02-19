// Conversational Agent Types
export interface ConversationalRequest {
  user_id: string;
  message: string;
  session_id?: string;
}

export interface ConversationalResponse {
  response: string;
  session_id: string;
  timestamp: string;
}

export interface ConversationHistoryResponse {
  messages: ConversationMessage[];
  count: number;
  user_id: string;
  session_id?: string;
}

// Designer Agent Types
export interface ImageConfig {
  width?: number;  // default 1024
  height?: number; // default 1024
  cfg_scale?: number; // default 7.0
  steps?: number; // default 50
}

export interface DesignerRequest {
  user_id: string;
  idea_description: string;
  image_config?: ImageConfig;
}

export interface DesignerResponse {
  image_url: string;
  image_key: string;
  timestamp: string;
}

// Cost Monitoring Types
export interface CostRequest {
  period?: 'current_month' | 'last_7_days' | 'last_30_days';
}

export interface ServiceCost {
  service: string;
  amount: number;
  unit: string;
}

export interface CostResponse {
  period: string;
  start_date: string;
  end_date: string;
  services: ServiceCost[];
  total: number;
  currency: string;
}

// Error Response Type
export interface ErrorResponse {
  error: string;
  error_code: string;
  timestamp: string;
  trace_id?: string;
}

// DynamoDB Types
export interface ConversationMessage {
  user_id: string;
  timestamp: number;
  session_id: string;
  message_type: 'user' | 'assistant';
  message_content: string;
  metadata?: Record<string, any>;
}
