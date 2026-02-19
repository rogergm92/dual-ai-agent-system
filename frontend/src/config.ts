// API endpoint configuration
// This will be replaced during deployment with the actual API Gateway URL

export const API_BASE_URL = (window as any).API_BASE_URL || 'https://d4ddzlu143.execute-api.us-east-1.amazonaws.com/prod';

export const API_ENDPOINTS = {
  conversational: `${API_BASE_URL}/conversational`,
  designer: `${API_BASE_URL}/designer`,
  costs: `${API_BASE_URL}/costs`,
  health: `${API_BASE_URL}/health`,
};
