This repository is a fork from the [main project](https://github.com/daisuke-awaji/decapcms-lambda-oauth2-backend) 

# DecapCMS Lambda Oauth2 Backend

DecapCMS is an open source project that you can use without using Netlify. In order to do so, you need a way to authenticate; one of the ways to do this is using GitHub oAuth. If you're going to do that though, you need a server-side component acting as the oAuth client, allowing your admin users to connect to GitHub's servers to authenticate.

This application "DecapCMS Lambda Oauth2 Backend" acts as a lightweight OAuth Provider wrapper that works on AWS Lambda and Amazon API Gateway instead of the Netlify Auth API.

# Feature

- [X] GitHub OAuth Provider

- [X] GitLab OAuth Provider

# PreDeploy

```
npm i
npm install aws-cdk-lib
```

# Deploy

## 1. OAuth Provider setup

You need to create an API application and make note of the Client ID and a Client Secret from Github or GitLab so that you can use them in your configuration.

1. In GitHub, go to your account Settings and select Developer Settings, then OAuth Apps or use [this shortcut](https://github.com/settings/developers).
2. Select Register a new application.
3. For the Authorization callback URL, enter https://xxxx.execute-api.ap-northeast-1.amazonaws.com/prod/callback. 

Set this value again after you deploy API Gateway.

## 2. Deploy API Gateway and AWS Lambda

Fill the Client ID and Client Secret, Project, and Allowed Domains (Should be the domains of the website as https://xyz.com) which is important to restrict access from unauthorized clients.

## 3. Run CDK
```
$ cdk deploy
```

Make a note of the API Gateway endpoint that is output to the console. Set this endpoint in the Authorization callback URL on the [GitHub Developer Settings page](https://github.com/settings/developers).

## 3. CMS Config

You also need to add `base_url` to the backend section of your DecapCMS's config file. `base_url` is the live URL of this repo with no trailing slashes.

```yaml
backend:
  name: github
  repo: user/repo # Path to your GitHub repository
  branch: main
  base_url: https://xxxx.execute-api.ap-northeast-1.amazonaws.com # your apigateway endpoint
To use GitLab, your frontend should call /auth?provider=gitlab and /callback?provider=gitlab.
  auth_endpoint: /prod/auth
```
