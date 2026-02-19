import { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from '../index';
import * as bedrockService from '../bedrock-service';
import * as s3Service from '../s3-service';

// Mock the services
jest.mock('../bedrock-service');
jest.mock('../s3-service');

const mockInvokeImageModel = bedrockService.invokeImageModel as jest.MockedFunction<typeof bedrockService.invokeImageModel>;
const mockStoreImageToS3 = s3Service.storeImageToS3 as jest.MockedFunction<typeof s3Service.storeImageToS3>;
const mockGeneratePresignedUrl = s3Service.generatePresignedUrl as jest.MockedFunction<typeof s3Service.generatePresignedUrl>;

describe('Designer Agent Lambda Handler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.IMAGE_BUCKET_NAME = 'test-bucket';
    
    const mockImageBuffer = Buffer.from('fake-image-data');
    mockInvokeImageModel.mockResolvedValue(mockImageBuffer);
    mockStoreImageToS3.mockResolvedValue('user123/1234567890-uuid.png');
    mockGeneratePresignedUrl.mockResolvedValue('https://s3.amazonaws.com/test-bucket/presigned-url');
  });

  afterEach(() => {
    delete process.env.IMAGE_BUCKET_NAME;
  });

  const createMockEvent = (body: any): APIGatewayProxyEvent => ({
    body: JSON.stringify(body),
    headers: {},
    multiValueHeaders: {},
    httpMethod: 'POST',
    isBase64Encoded: false,
    path: '/designer',
    pathParameters: null,
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    stageVariables: null,
    requestContext: {
      accountId: '123456789012',
      apiId: 'test-api',
      protocol: 'HTTP/1.1',
      httpMethod: 'POST',
      path: '/designer',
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
      resourcePath: '/designer',
    },
    resource: '/designer',
  });

  describe('Valid image generation requests', () => {
    it('should process a valid image generation request', async () => {
      const event = createMockEvent({
        user_id: 'user123',
        idea_description: 'A beautiful sunset over mountains',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(result.headers?.['Content-Type']).toBe('application/json');
      
      const body = JSON.parse(result.body);
      expect(body.image_url).toBe('https://s3.amazonaws.com/test-bucket/presigned-url');
      expect(body.image_key).toBe('user123/1234567890-uuid.png');
      expect(body.timestamp).toBeDefined();

      expect(mockInvokeImageModel).toHaveBeenCalledWith('A beautiful sunset over mountains', {});
      expect(mockStoreImageToS3).toHaveBeenCalled();
      expect(mockGeneratePresignedUrl).toHaveBeenCalledWith('test-bucket', 'user123/1234567890-uuid.png', 3600);
    });

    it('should process request with custom image configuration', async () => {
      const event = createMockEvent({
        user_id: 'user123',
        idea_description: 'A futuristic city',
        image_config: {
          width: 512,
          height: 512,
          cfg_scale: 10,
          steps: 75,
        },
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(200);
      expect(mockInvokeImageModel).toHaveBeenCalledWith('A futuristic city', {
        width: 512,
        height: 512,
        cfg_scale: 10,
        steps: 75,
      });
    });
  });

  describe('Error handling for invalid descriptions', () => {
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
        idea_description: 'A sunset',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error_code).toBe('INVALID_USER_ID');
    });

    it('should return 400 when idea_description is missing', async () => {
      const event = createMockEvent({
        user_id: 'user123',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error_code).toBe('INVALID_DESCRIPTION');
    });

    it('should return 400 when description is too short', async () => {
      const event = createMockEvent({
        user_id: 'user123',
        idea_description: 'short',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error_code).toBe('DESCRIPTION_TOO_SHORT');
    });

    it('should return 400 when image config width is invalid', async () => {
      const event = createMockEvent({
        user_id: 'user123',
        idea_description: 'A valid description',
        image_config: {
          width: 100, // Too small
        },
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(400);
      const body = JSON.parse(result.body);
      expect(body.error_code).toBe('INVALID_IMAGE_CONFIG');
      expect(body.error).toContain('width');
    });
  });

  describe('Error handling when Bedrock unavailable', () => {
    it('should return 502 when Bedrock fails', async () => {
      mockInvokeImageModel.mockRejectedValue(new Error('Bedrock service unavailable'));

      const event = createMockEvent({
        user_id: 'user123',
        idea_description: 'A beautiful landscape',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(502);
      const body = JSON.parse(result.body);
      expect(body.error_code).toBe('BEDROCK_ERROR');
      expect(body.error).toContain('Bedrock service unavailable');
    });
  });

  describe('Error handling when S3 unavailable', () => {
    it('should return 503 when S3 storage fails', async () => {
      mockStoreImageToS3.mockRejectedValue(new Error('S3 service unavailable'));

      const event = createMockEvent({
        user_id: 'user123',
        idea_description: 'A beautiful landscape',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(503);
      const body = JSON.parse(result.body);
      expect(body.error_code).toBe('S3_ERROR');
      expect(body.error).toContain('S3 service unavailable');
    });

    it('should return 500 when IMAGE_BUCKET_NAME is not set', async () => {
      delete process.env.IMAGE_BUCKET_NAME;

      const event = createMockEvent({
        user_id: 'user123',
        idea_description: 'A beautiful landscape',
      });

      const result = await handler(event);

      expect(result.statusCode).toBe(500);
      const body = JSON.parse(result.body);
      expect(body.error_code).toBe('CONFIGURATION_ERROR');
    });
  });
});
