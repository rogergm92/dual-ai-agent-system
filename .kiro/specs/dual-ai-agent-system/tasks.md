# Implementation Plan: Dual AI Agent System

## Overview

This implementation plan breaks down the dual AI agent system into incremental, testable steps. The approach follows a bottom-up strategy: infrastructure first, then core services, then Lambda functions, then frontend, and finally integration and testing.

## Tasks

- [x] 1. Set up project structure and shared types
  - Create directory structure for infrastructure, lambda functions, frontend, and scripts
  - Create shared TypeScript types package for request/response interfaces
  - Set up package.json files with dependencies
  - Configure TypeScript for all packages
  - _Requirements: 5.1_

- [x] 2. Implement CDK infrastructure stack
  - [x] 2.1 Create main CDK stack with resource tagging
    - Define DualAgentStack class
    - Configure stack-level tags (Project, Environment, ManagedBy)
    - Set up stack outputs for API endpoint and frontend URL
    - _Requirements: 5.1, 5.7, 11.6_
  
  - [x] 2.2 Create DynamoDB table for conversation history
    - Define table with user_id (PK) and timestamp (SK)
    - Add GSI for session_id queries
    - Configure TTL for 30-day retention
    - Apply resource tags
    - _Requirements: 5.4, 9.1, 9.4, 11.6_
  
  - [x] 2.3 Create S3 buckets for images and frontend
    - Create images bucket with lifecycle policy (30-day deletion)
    - Create frontend bucket with static website hosting
    - Configure CORS for both buckets
    - Apply resource tags
    - _Requirements: 5.1, 11.5, 11.6_
  
  - [x] 2.4 Create API Gateway REST API
    - Define REST API with CORS enabled
    - Create resources: /conversational, /designer, /costs, /health
    - Configure Lambda proxy integrations (placeholders)
    - Apply resource tags
    - _Requirements: 5.5, 7.1, 7.2, 7.3, 11.6_
  
  - [x] 2.5 Set up CloudWatch log groups and X-Ray tracing
    - Create log groups for each Lambda function
    - Enable X-Ray tracing on API Gateway and Lambda
    - Configure log retention (30 days for POC)
    - Apply resource tags
    - _Requirements: 4.1, 4.2, 4.3, 5.6, 11.6_
  
  - [ ]* 2.6 Write CDK infrastructure tests
    - Test stack synthesis succeeds
    - Test all resources have required tags
    - Test DynamoDB table configuration
    - Test S3 bucket configuration
    - Test API Gateway endpoints defined

- [x] 3. Implement Conversational Agent Lambda
  - [x] 3.1 Create Bedrock service for Claude integration
    - Implement invokeModel function using AWS SDK v3
    - Handle conversation history in prompt formatting
    - Implement retry logic with exponential backoff
    - Add error handling for Bedrock API failures
    - _Requirements: 1.1, 6.1, 8.2_
  
  - [x] 3.2 Create memory service for DynamoDB operations
    - Implement retrieveConversationHistory function
    - Implement storeInteraction function
    - Handle DynamoDB errors gracefully
    - Support session-based queries using GSI
    - _Requirements: 1.2, 1.3, 9.1, 9.2, 9.5_
  
  - [x] 3.3 Implement conversation service for business logic
    - Handle note-taking operations (create, read, update, delete)
    - Handle order management operations
    - Handle table generation requests
    - Handle item counting requests
    - Validate input data before processing
    - _Requirements: 1.4, 1.5, 2.1, 2.2, 2.3_
  
  - [x] 3.4 Create Lambda handler with tracing
    - Parse and validate incoming requests
    - Integrate Bedrock, memory, and conversation services
    - Generate session_id if not provided
    - Format responses with proper structure
    - Log all operations with X-Ray trace IDs
    - Return structured error responses
    - _Requirements: 1.1, 4.1, 4.3, 4.5, 8.1_
  
  - [ ]* 3.5 Write property test for conversation round-trip persistence
    - **Property 1: Conversation Round-Trip Persistence**
    - **Validates: Requirements 1.1, 1.2, 1.3**
  
  - [ ]* 3.6 Write property test for structured data management
    - **Property 2: Structured Data Management**
    - **Validates: Requirements 1.4, 1.5, 2.1**
  
  - [ ]* 3.7 Write property test for accurate item counting
    - **Property 3: Accurate Item Counting**
    - **Validates: Requirements 2.2**
  
  - [ ]* 3.8 Write property test for input validation rejection
    - **Property 4: Input Validation Rejection**
    - **Validates: Requirements 2.3, 3.4**
  
  - [ ]* 3.9 Write unit tests for conversational agent
    - Test valid conversation requests
    - Test note CRUD operations with specific examples
    - Test order management with specific examples
    - Test error handling when DynamoDB unavailable
    - Test error handling when Bedrock unavailable

- [x] 4. Implement Designer Agent Lambda
  - [x] 4.1 Create Bedrock service for Stable Image Ultra integration
    - Implement invokeImageModel function using AWS SDK v3
    - Handle image configuration parameters
    - Implement retry logic with exponential backoff
    - Add error handling for Bedrock API failures
    - _Requirements: 3.1, 6.2, 8.2_
  
  - [x] 4.2 Create S3 service for image storage
    - Implement storeImageToS3 function
    - Generate unique image keys with user_id and timestamp
    - Add metadata to S3 objects (user-id, idea-description, timestamp, model-id)
    - Implement generatePresignedUrl function (1 hour expiration)
    - Handle S3 errors with retry logic
    - _Requirements: 3.2, 8.3_
  
  - [x] 4.3 Create Lambda handler with tracing
    - Parse and validate incoming requests
    - Validate idea description meets minimum requirements
    - Integrate Bedrock and S3 services
    - Format responses with image URL and key
    - Log all operations with X-Ray trace IDs
    - Return structured error responses
    - _Requirements: 3.1, 3.3, 3.4, 4.1, 4.3, 4.5, 8.1_
  
  - [ ]* 4.4 Write property test for image generation response
    - **Property 5: Image Generation Response**
    - **Validates: Requirements 3.1, 3.2**
  
  - [ ]* 4.5 Write unit tests for designer agent
    - Test valid image generation requests
    - Test image storage to S3
    - Test presigned URL generation
    - Test error handling for invalid descriptions
    - Test error handling when Bedrock unavailable
    - Test error handling when S3 unavailable

- [x] 5. Checkpoint - Ensure core Lambda functions work
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement Cost Monitoring Lambda
  - [x] 6.1 Create Cost Explorer service
    - Implement queryCostExplorer function using AWS SDK v3
    - Filter costs by project tags
    - Group costs by AWS service
    - Support multiple time periods (current_month, last_7_days, last_30_days)
    - _Requirements: 11.7_
  
  - [x] 6.2 Create Lambda handler
    - Parse query parameters for period selection
    - Call Cost Explorer service
    - Format response with service breakdown and total
    - Log operations to CloudWatch
    - Return structured error responses
    - _Requirements: 11.7, 4.1, 4.3, 8.1_
  
  - [ ]* 6.3 Write unit tests for cost monitoring
    - Test cost query for current month
    - Test cost query for last 7 days
    - Test cost query for last 30 days
    - Test cost grouping by service
    - Test error handling when Cost Explorer unavailable

- [x] 7. Wire Lambda functions to API Gateway
  - [x] 7.1 Create Lambda functions in CDK stack
    - Define conversational agent Lambda with environment variables
    - Define designer agent Lambda with environment variables
    - Define cost monitoring Lambda with environment variables
    - Configure timeouts (30s for conversational, 60s for designer, 10s for costs)
    - Grant IAM permissions (Bedrock, DynamoDB, S3, Cost Explorer)
    - Enable X-Ray tracing
    - Apply resource tags
    - _Requirements: 5.2, 5.3, 5.4, 6.4, 11.6_
  
  - [x] 7.2 Connect Lambda functions to API Gateway
    - Integrate conversational Lambda with POST /conversational
    - Integrate designer Lambda with POST /designer
    - Integrate cost monitoring Lambda with GET /costs
    - Add health check endpoint GET /health
    - _Requirements: 7.1, 7.2, 7.4_
  
  - [ ]* 7.3 Write property test for API request routing
    - **Property 7: API Request Routing**
    - **Validates: Requirements 7.4**

- [x] 8. Implement frontend web application
  - [x] 8.1 Create API client module
    - Implement sendMessage function for conversational agent
    - Implement generateImage function for designer agent
    - Implement getCosts function for cost monitoring
    - Handle API errors and display user-friendly messages
    - Configure API base URL from environment/config
    - _Requirements: 7.1, 7.2, 7.3_
  
  - [x] 8.2 Create dashboard page (index.html)
    - Display cost overview widget
    - Add navigation links to agent pages
    - Show system health status
    - Apply basic styling
    - _Requirements: 11.7_
  
  - [x] 8.3 Create conversational agent page (conversational.html)
    - Build chat interface with message history
    - Implement message sending functionality
    - Display user and assistant messages
    - Handle session management
    - Show loading states
    - _Requirements: 1.1, 1.2, 1.3_
  
  - [x] 8.4 Create designer agent page (designer.html)
    - Build text input for idea descriptions
    - Add image configuration options (width, height, cfg_scale, steps)
    - Display generated images
    - Create image gallery for history
    - Show loading states during generation
    - _Requirements: 3.1, 3.2_
  
  - [x] 8.5 Create cost monitoring page (costs.html)
    - Fetch and display cost data on page load
    - Show cost breakdown by service
    - Display total spending
    - Add period selector (current month, last 7 days, last 30 days)
    - Add refresh button
    - Create simple bar chart visualization
    - _Requirements: 11.7_
  
  - [x] 8.6 Deploy frontend to S3
    - Build frontend assets
    - Upload to S3 frontend bucket
    - Configure bucket for static website hosting
    - Update API endpoint configuration
    - _Requirements: 5.1_

- [x] 9. Implement cleanup script
  - [x] 9.1 Create cleanup script
    - Empty S3 images bucket
    - Empty S3 frontend bucket
    - Execute cdk destroy command
    - Verify all resources deleted using Resource Groups Tagging API
    - Report any remaining resources
    - _Requirements: 11.1, 11.2, 11.3_
  
  - [ ]* 9.2 Test cleanup script
    - Deploy stack
    - Run cleanup script
    - Verify all resources removed

- [ ] 10. Implement comprehensive tracing and logging
  - [ ]* 10.1 Write property test for comprehensive trace logging
    - **Property 6: Comprehensive Trace Logging**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.5**
  
  - [ ]* 10.2 Write property test for structured error responses
    - **Property 8: Structured Error Responses**
    - **Validates: Requirements 8.1**
  
  - [ ]* 10.3 Write property test for chronological message ordering
    - **Property 9: Chronological Message Ordering**
    - **Validates: Requirements 9.2**
  
  - [ ]* 10.4 Write property test for message metadata completeness
    - **Property 10: Message Metadata Completeness**
    - **Validates: Requirements 9.1, 9.5**
  
  - [ ]* 10.5 Write property test for resource identification
    - **Property 11: Resource Identification**
    - **Validates: Requirements 11.4, 11.6**

- [ ] 11. Integration testing and validation
  - [ ]* 11.1 Test conversational agent end-to-end flow
    - Send message via API
    - Verify response structure
    - Verify DynamoDB storage
    - Verify CloudWatch logs
  
  - [ ]* 11.2 Test designer agent end-to-end flow
    - Send image generation request via API
    - Verify image generated
    - Verify S3 storage
    - Verify presigned URL works
    - Verify CloudWatch logs
  
  - [ ]* 11.3 Test cost monitoring end-to-end flow
    - Query costs via API
    - Verify response format
    - Verify cost data accuracy
  
  - [ ]* 11.4 Test frontend integration
    - Test chat interface with conversational agent
    - Test designer interface with image generation
    - Test cost monitoring dashboard
    - Verify all API calls work from frontend
  
  - [ ]* 11.5 Test error handling scenarios
    - Trigger Bedrock unavailability
    - Trigger DynamoDB unavailability
    - Trigger S3 unavailability
    - Verify error responses and logging

- [ ] 12. Final checkpoint and documentation
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Property tests validate universal correctness properties (minimum 100 iterations each)
- Unit tests validate specific examples and edge cases
- Integration tests verify end-to-end flows
- The implementation follows a bottom-up approach: infrastructure → services → handlers → frontend → integration
