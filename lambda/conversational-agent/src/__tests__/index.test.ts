import { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from '../index';
import * as bedrockService from '../bedrock-service';
import * as memoryService from '../memory-service';

// Mock the services
jest.mock('../bedrock-service');
jest.mock('../memory-service');

const mockInvokeModel = bedrockService.invokeModel as jest.MockedFunction<typeof bedrockService.invokeModel>;
const mockRetrieveConversationHistory = memoryService.retrieveConversationHistory as jest.MockedFunction<typeof memoryService.retrieveConversationHistory>;
const mockStoreInteraction = memoryService.storeInteraction as jest.MockedFunction<typeof memoryService.storeInteraction>;

describe('Conversational Agent Lambda Handler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRetrieveConversationHistory.mockResolvedValue([]);
    mockInvokeModel.mockResolvedValue('Test response from AI');
    mockStoreInteraction.mockResolvedValue();
  });

  const createMockEvent = (body: any): APIGatewayProxyEvent => ({
    body: JSON.stringify(body),
    headers: {},
    multiValueHeaders: {},
    httpMethod: 'POST',
    isBase64Encoded: false,
    path: '/conversational',
    pathParameters: null,
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    stageVariables: null,
    requestContext: {
      accountId: '123456789012',
      apiId: 'test-api',
      protocol: 'HTTP/1.1',
      httpMethod: 'POST',
      path: '/conversational',
      stage: 'test',
      requestId: 'test-request-id',
      requestTime: '01/Jan/2024:00:00:00 +0000',
      requestTimeEpoch: 1704067200000,
      identity: {
        cognitoIdentityPoolId: null,
        accountId: null,
        cognitoIdentityId: null,
        caller: null,
        sourceIp: '127.0.0.1',
        principalOrgId: null,
        accessKey: null,
        cognitoAuthenticationType: null,
        cognitoAuthenticationProvider: null,
        userArn: null,
        userAgent: 'test-agent',
        user: null,
        apiKey: null,
        apiKeyId: null,
        clientCert: null,
      },
      authorizer: null,
      resourceId: 'test-resource',
      resourcePath: '/conversational',
    },
    resource: '/conversational',
  });

  describe('Valid conversation requests', () => {
    it('should process a valid conversation request and return a response', async () => {
      const event = createMockEvent({
        user_id: 'user123',
        message: 'Hello, how are you?',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(result.headers?.['Content-Type']).toBe('application/json');
      
      const body = JSON.parse(result.body);
      expect(body.response).toBe('Test response from AI');
      expect(body.session_id).toBeDefined();
      expect(body.timestamp).toBeDefined();

      expect(mockRetrieveConversationHistory).toHaveBeenCalledWith('user123', expect.any(String), 10);
      expect(mockInvokeModel).toHaveBeenCalledWith('Hello, how are you?', []);
      expect(mockStoreInteraction).toHaveBeenCalledWith('user123', expect.any(String), 'Hello, how are you?', 'Test response from AI');
    });

    it('should use provided session_id if available', async () => {
      const event = createMockEvent({
        user_id: 'user123',
        message: 'Hello again',
        session_id: 'session-456',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      const body = JSON.parse(result.body);
      expect(body.session_id).toBe('session-456');

      expect(mockRetrieveConversationHistory).toHaveBeenCalledWith('user123', 'session-456', 10);
    });
  });

  describe('Error handling', () => {
    it('should return 400 when request body is missing', async () => {
      const event = createMockEvent(null);
      event.body = null;

      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error_code).toBe('MISSING_BODY');
    });

    it('should return 400 when JSON is invalid', async () => {
      const event = createMockEvent(null);
      event.body = 'invalid json{';

      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error_code).toBe('INVALID_JSON');
    });

    it('should return 400 when user_id is missing', async () => {
      const event = createMockEvent({
        message: 'Hello',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error_code).toBe('INVALID_USER_ID');
    });

    it('should return 400 when message is missing', async () => {
      const event = createMockEvent({
        user_id: 'user123',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error_code).toBe('INVALID_MESSAGE');
    });

    it('should return 502 when Bedrock is unavailable', async () => {
      mockInvokeModel.mockRejectedValue(new Error('Bedrock service unavailable'));

      const event = createMockEvent({
        user_id: 'user123',
        message: 'Hello',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(502);
      const body = JSON.parse(result.body);
      expect(body.error_code).toBe('BEDROCK_ERROR');
      expect(body.error).toContain('Bedrock service unavailable');
    });

    it('should continue without history when DynamoDB is unavailable', async () => {
      mockRetrieveConversationHistory.mockRejectedValue(new Error('DynamoDB unavailable'));

      const event = createMockEvent({
        user_id: 'user123',
        message: 'Hello',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockInvokeModel).toHaveBeenCalledWith('Hello', []);
    });
  });
});
