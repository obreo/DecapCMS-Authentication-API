import * as cdk from "aws-cdk-lib";
import { LambdaRestApi } from "aws-cdk-lib/aws-apigateway";
import { Runtime } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { Construct } from "constructs";
import * as ssm from "aws-cdk-lib/aws-ssm";
import * as iam from "aws-cdk-lib/aws-iam";
import * as dotenv from 'dotenv';
import { Project } from "aws-cdk-lib/aws-codebuild";
dotenv.config();

const clientName = process.env.PROJECT || "CDK";
const ssmPrefix = `/${clientName}/DecapCMSOAuthBackend`;

// These should be set in your .env file
const githubClientId = process.env.OAUTH_GITHUB_CLIENT_ID || "";
const githubClientSecret = process.env.OAUTH_GITHUB_CLIENT_SECRET || "";
const gitlabClientId = process.env.OAUTH_GITLAB_CLIENT_ID || "";
const gitlabClientSecret = process.env.OAUTH_GITLAB_CLIENT_SECRET || "";
const allowedOrigins = process.env.ALLOWED_ORIGINS || "";
//console.log('Environment variables:');
//console.log(process.env);
export class DecapCMSLambdaOauth2BackendStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // Create SSM parameters for GitHub
  let githubClientIdParam: ssm.StringParameter;
  let githubClientSecretParam: ssm.StringParameter;
  let gitlabClientIdParam: ssm.StringParameter;
  let gitlabClientSecretParam: ssm.StringParameter;

  // Create SSM parameters for GitHub and GitLab OAuth credentials
  if (githubClientId != "" && githubClientSecret != "") {
    githubClientIdParam = new ssm.StringParameter(this, "GithubClientIdParam", {
      parameterName: `${ssmPrefix}/OAUTH_GITHUB_CLIENT_ID`,
      stringValue: githubClientId,
    });
    githubClientSecretParam = new ssm.StringParameter(this, "GithubClientSecretParam", {
      parameterName: `${ssmPrefix}/OAUTH_GITHUB_CLIENT_SECRET`,
      stringValue: githubClientSecret,
    });
  }

  if (gitlabClientId != "" && gitlabClientSecret != "") {
    gitlabClientIdParam = new ssm.StringParameter(this, "GitlabClientIdParam", {
      parameterName: `${ssmPrefix}/OAUTH_GITLAB_CLIENT_ID`,
      stringValue: gitlabClientId,
    });
    gitlabClientSecretParam = new ssm.StringParameter(this, "GitlabClientSecretParam", {
      parameterName: `${ssmPrefix}/OAUTH_GITLAB_CLIENT_SECRET`,
      stringValue: gitlabClientSecret,
    });
  }

    // Attaching IAM policy to allow Lambda to read SSM parameters
    const iamRoleForLambda = new iam.Role(this, "SSMSecureStringLambdaRole", {
      assumedBy: new iam.ServicePrincipal("lambda.amazonaws.com"),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName("service-role/AWSLambdaBasicExecutionRole"),
        iam.ManagedPolicy.fromAwsManagedPolicyName("AmazonSSMReadOnlyAccess"),
      ],
    });

    // Create an API Gateway REST API with the default path function
    const api = new LambdaRestApi(this, `${clientName}-OAuth2BackendAPI`, {
      proxy: false,
    });

    // Now pass api.url as API_BASE_URL to the Lambda functions
    const lambdaEnv = {
      OAUTH_GITHUB_CLIENT_ID: githubClientId,
      OAUTH_GITHUB_CLIENT_SECRET: githubClientSecret,
      OAUTH_GITLAB_CLIENT_ID: gitlabClientId,
      OAUTH_GITLAB_CLIENT_SECRET: gitlabClientSecret,
      ALLOWED_ORIGINS: allowedOrigins,
      PROJECT: clientName,
    };

    // create lambda functions for auth and callback
    const authFunction = new NodejsFunction(this, `${clientName}-AuthFunction`, {
      entry: "src/auth.ts",
      handler: "handler",
      runtime: Runtime.NODEJS_22_X,
      role: iamRoleForLambda,
      environment: lambdaEnv,
    });

    const callbackFunction = new NodejsFunction(this, `${clientName}-CallbackFunction`, {
      entry: "src/callback.ts",
      handler: "handler",
      runtime: Runtime.NODEJS_22_X,
      role: iamRoleForLambda,
      environment: lambdaEnv,
    });

    // Add the callback resource to the API Gateway with GET method
    const auth = api.root.addResource("auth");
    auth.addMethod("GET", new cdk.aws_apigateway.LambdaIntegration(authFunction));

    // Add the callback resource to the API Gateway with GET method
    const callback = api.root.addResource("callback");
    callback.addMethod("GET", new cdk.aws_apigateway.LambdaIntegration(callbackFunction));

    // Output the API URL and paths
    new cdk.CfnOutput(this, "authpath", {
      value: api.url + "auth",
      description: "auth",
    });
    new cdk.CfnOutput(this, "callbackpath", {
      value: api.url + "callback",
      description: "callback",
    });
  }
}
