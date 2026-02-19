#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { DualAgentStack } from '../lib/dual-agent-stack';

const app = new cdk.App();

new DualAgentStack(app, 'DualAgentStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
  description: 'Dual AI Agent System - Conversational and Designer agents with memory and tracing',
});

app.synth();
