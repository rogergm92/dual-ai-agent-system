// Shared TypeScript types for frontend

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

export interface ImageConfig {
  width?: number;
  height?: number;
  cfg_scale?: number;
  steps?: number;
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

export interface ErrorResponse {
  error: string;
  error_code: string;
  timestamp: string;
  trace_id?: string;
}
