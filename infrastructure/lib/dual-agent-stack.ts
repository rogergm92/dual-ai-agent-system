import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';
import * as path from 'path';

export class DualAgentStack extends cdk.Stack {
  public readonly conversationTable: dynamodb.Table;
  public readonly imagesBucket: s3.Bucket;
  public readonly frontendBucket: s3.Bucket;
  public readonly api: apigateway.RestApi;
  public readonly conversationalLogGroup: logs.LogGroup;
  public readonly designerLogGroup: logs.LogGroup;
  public readonly costMonitoringLogGroup: logs.LogGroup;
  public readonly conversationalLambda: lambda.Function;
  public readonly designerLambda: lambda.Function;
  public readonly costMonitoringLambda: lambda.Function;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // Apply stack-level tags for resource identification and cost tracking
    cdk.Tags.of(this).add('Project', 'dual-ai-agent-system');
    cdk.Tags.of(this).add('Environment', 'poc');
    cdk.Tags.of(this).add('ManagedBy', 'cdk');

    // DynamoDB table for conversation history
    this.conversationTable = new dynamodb.Table(this, 'ConversationTable', {
      tableName: 'dual-agent-conversations',
      partitionKey: {
        name: 'user_id',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'timestamp',
        type: dynamodb.AttributeType.NUMBER,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'ttl_expiry',
      removalPolicy: cdk.RemovalPolicy.DESTROY, // POC - destroy on stack deletion
    });

    // Add GSI for session_id queries
    this.conversationTable.addGlobalSecondaryIndex({
      indexName: 'session-index',
      partitionKey: {
        name: 'session_id',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'timestamp',
        type: dynamodb.AttributeType.NUMBER,
      },
    });

    // S3 bucket for generated images
    this.imagesBucket = new s3.Bucket(this, 'ImagesBucket', {
      bucketName: `dual-agent-images-${cdk.Aws.ACCOUNT_ID}-${cdk.Aws.REGION}`,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true, // POC - automatically delete objects on stack deletion
      cors: [
        {
          allowedMethods: [
            s3.HttpMethods.GET,
            s3.HttpMethods.PUT,
            s3.HttpMethods.POST,
          ],
          allowedOrigins: ['*'], // POC - allow all origins
          allowedHeaders: ['*'],
          maxAge: 3000,
        },
      ],
      lifecycleRules: [
        {
          id: 'DeleteAfter30Days',
          enabled: true,
          expiration: cdk.Duration.days(30),
        },
      ],
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL, // Use presigned URLs
    });

    // S3 bucket for frontend static website
    this.frontendBucket = new s3.Bucket(this, 'FrontendBucket', {
      bucketName: `dual-agent-frontend-${cdk.Aws.ACCOUNT_ID}-${cdk.Aws.REGION}`,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true, // POC - automatically delete objects on stack deletion
      websiteIndexDocument: 'index.html',
      websiteErrorDocument: 'error.html',
      publicReadAccess: true, // POC - enable public access for static website
      blockPublicAccess: new s3.BlockPublicAccess({
        blockPublicAcls: false,
        blockPublicPolicy: false,
        ignorePublicAcls: false,
        restrictPublicBuckets: false,
      }),
      cors: [
        {
          allowedMethods: [s3.HttpMethods.GET],
          allowedOrigins: ['*'], // POC - allow all origins
          allowedHeaders: ['*'],
          maxAge: 3000,
        },
      ],
    });

    // CloudWatch Log Groups for Lambda functions
    this.conversationalLogGroup = new logs.LogGroup(this, 'ConversationalLogGroup', {
      logGroupName: '/aws/lambda/dual-agent-conversational',
      retention: logs.RetentionDays.ONE_MONTH, // 30 days for POC
      removalPolicy: cdk.RemovalPolicy.DESTROY, // POC - destroy on stack deletion
    });

    this.designerLogGroup = new logs.LogGroup(this, 'DesignerLogGroup', {
      logGroupName: '/aws/lambda/dual-agent-designer',
      retention: logs.RetentionDays.ONE_MONTH, // 30 days for POC
      removalPolicy: cdk.RemovalPolicy.DESTROY, // POC - destroy on stack deletion
    });

    this.costMonitoringLogGroup = new logs.LogGroup(this, 'CostMonitoringLogGroup', {
      logGroupName: '/aws/lambda/dual-agent-cost-monitoring',
      retention: logs.RetentionDays.ONE_MONTH, // 30 days for POC
      removalPolicy: cdk.RemovalPolicy.DESTROY, // POC - destroy on stack deletion
    });

    // Lambda Functions
    
    // Conversational Agent Lambda
    this.conversationalLambda = new lambda.Function(this, 'ConversationalLambda', {
      functionName: 'dual-agent-conversational',
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'dist/index.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '../../lambda/conversational-agent')),
      timeout: cdk.Duration.seconds(30),
      memorySize: 512,
      environment: {
        CONVERSATION_TABLE_NAME: this.conversationTable.tableName,
        BEDROCK_MODEL_ID: 'amazon.nova-pro-v1:0',
        AWS_XRAY_TRACING_ENABLED: 'true',
      },
      tracing: lambda.Tracing.ACTIVE, // Enable X-Ray tracing
      logGroup: this.conversationalLogGroup,
    });

    // Grant permissions to conversational Lambda
    this.conversationTable.grantReadWriteData(this.conversationalLambda);
    this.conversationalLambda.addToRolePolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: ['bedrock:InvokeModel'],
        resources: ['*'], // Bedrock models don't have specific ARNs
      })
    );

    // Designer Agent Lambda
    this.designerLambda = new lambda.Function(this, 'DesignerLambda', {
      functionName: 'dual-agent-designer',
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'dist/index.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '../../lambda/designer-agent')),
      timeout: cdk.Duration.seconds(60),
      memorySize: 1024,
      environment: {
        IMAGE_BUCKET_NAME: this.imagesBucket.bucketName,
        BEDROCK_MODEL_ID: 'amazon.titan-image-generator-v2:0',
        AWS_XRAY_TRACING_ENABLED: 'true',
      },
      tracing: lambda.Tracing.ACTIVE, // Enable X-Ray tracing
      logGroup: this.designerLogGroup,
    });

    // Grant permissions to designer Lambda
    this.imagesBucket.grantReadWrite(this.designerLambda);
    this.designerLambda.addToRolePolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: ['bedrock:InvokeModel'],
        resources: ['*'], // Bedrock models don't have specific ARNs
      })
    );

    // Cost Monitoring Lambda
    this.costMonitoringLambda = new lambda.Function(this, 'CostMonitoringLambda', {
      functionName: 'dual-agent-cost-monitoring',
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'dist/index.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, '../../lambda/cost-monitoring')),
      timeout: cdk.Duration.seconds(10),
      memorySize: 256,
      environment: {
        PROJECT_TAG_KEY: 'Project',
        PROJECT_TAG_VALUE: 'dual-ai-agent-system',
      },
      tracing: lambda.Tracing.ACTIVE, // Enable X-Ray tracing
      logGroup: this.costMonitoringLogGroup,
    });

    // Grant permissions to cost monitoring Lambda
    this.costMonitoringLambda.addToRolePolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: [
          'ce:GetCostAndUsage',
          'ce:GetCostForecast',
        ],
        resources: ['*'], // Cost Explorer doesn't support resource-level permissions
      })
    );

    // API Gateway REST API
    this.api = new apigateway.RestApi(this, 'DualAgentApi', {
      restApiName: 'dual-agent-api',
      description: 'API for Dual AI Agent System',
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS, // POC - allow all origins
        allowMethods: apigateway.Cors.ALL_METHODS,
        allowHeaders: [
          'Content-Type',
          'X-Amz-Date',
          'Authorization',
          'X-Api-Key',
          'X-Amz-Security-Token',
          'X-Amz-User-Agent',
        ],
        allowCredentials: false,
        statusCode: 200,
      },
      deployOptions: {
        stageName: 'prod',
        tracingEnabled: true, // Enable X-Ray tracing
      },
    });

    // Create API resources
    const conversationalResource = this.api.root.addResource('conversational');
    const designerResource = this.api.root.addResource('designer');
    const costsResource = this.api.root.addResource('costs');
    const healthResource = this.api.root.addResource('health');

    // Lambda integrations
    const conversationalIntegration = new apigateway.LambdaIntegration(this.conversationalLambda, {
      proxy: true,
    });

    const designerIntegration = new apigateway.LambdaIntegration(this.designerLambda, {
      proxy: true,
    });

    const costMonitoringIntegration = new apigateway.LambdaIntegration(this.costMonitoringLambda, {
      proxy: true,
    });

    // Health check mock integration
    const healthIntegration = new apigateway.MockIntegration({
      integrationResponses: [
        {
          statusCode: '200',
          responseParameters: {
            'method.response.header.Access-Control-Allow-Origin': "'*'",
            'method.response.header.Access-Control-Allow-Headers': "'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token'",
            'method.response.header.Access-Control-Allow-Methods': "'GET,OPTIONS'",
          },
          responseTemplates: {
            'application/json': JSON.stringify({
              status: 'healthy',
              timestamp: '$context.requestTime',
            }),
          },
        },
      ],
      requestTemplates: {
        'application/json': '{"statusCode": 200}',
      },
    });

    // Add methods with Lambda integrations
    conversationalResource.addMethod('POST', conversationalIntegration);
    conversationalResource.addMethod('GET', conversationalIntegration); // For history retrieval
    designerResource.addMethod('POST', designerIntegration);
    costsResource.addMethod('GET', costMonitoringIntegration);
    healthResource.addMethod('GET', healthIntegration, {
      methodResponses: [
        {
          statusCode: '200',
          responseParameters: {
            'method.response.header.Access-Control-Allow-Origin': true,
            'method.response.header.Access-Control-Allow-Headers': true,
            'method.response.header.Access-Control-Allow-Methods': true,
          },
        },
      ],
    });

    // Stack outputs
    new cdk.CfnOutput(this, 'ApiEndpoint', {
      value: this.api.url,
      description: 'API Gateway endpoint URL',
      exportName: 'DualAgentApiEndpoint',
    });

    new cdk.CfnOutput(this, 'FrontendUrl', {
      value: this.frontendBucket.bucketWebsiteUrl,
      description: 'Frontend static website URL',
      exportName: 'DualAgentFrontendUrl',
    });

    new cdk.CfnOutput(this, 'ConversationTableName', {
      value: this.conversationTable.tableName,
      description: 'DynamoDB conversation table name',
      exportName: 'DualAgentConversationTableName',
    });

    new cdk.CfnOutput(this, 'ImagesBucketName', {
      value: this.imagesBucket.bucketName,
      description: 'S3 images bucket name',
      exportName: 'DualAgentImagesBucketName',
    });
  }
}
