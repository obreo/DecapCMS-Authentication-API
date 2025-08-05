import { APIGatewayProxyEventV2, APIGatewayProxyHandler } from "aws-lambda";
import { config } from "./lib/config";
import { scopes } from "./lib/scopes";
import * as crypto from "crypto";

function getBaseUrl(event: any) {
  const proto = event.headers["x-forwarded-proto"] || "https";
  const host = event.headers["host"] || event.requestContext?.domainName;
  if (!host) {
    throw new Error("Unable to determine host from request event");
  }
  const stage = event.requestContext?.stage ? `/${event.requestContext.stage}` : "";
  return `${proto}://${host}${stage}/`;
}



export const handler: APIGatewayProxyHandler = async (event) => {

  // Validate endpoint
  const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || [];

  const origin = event.headers.origin;
  const site_id = event.queryStringParameters?.site_id;
  if (site_id && !allowedOrigins.includes(site_id)) {
    return {
      statusCode: 403,
      body: JSON.stringify({ message: "Forbidden. Leave and Get a Life!" }),
    };
  }
  if (origin && !allowedOrigins.includes(origin)) {
    return {
      statusCode: 403,
      body: JSON.stringify({ message: "Forbidden. Leave and Get a Life!" }),
    };
  }
  // Get provider from query string, default to github
  const provider = (event.queryStringParameters?.provider || "github").toLowerCase();

  // Validate provider
  if (!["github", "gitlab"].includes(provider)) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Invalid provider" }),
    };
  }

  const state = crypto.randomBytes(16).toString("hex");
  const oauthConfig = config(provider as "github" | "gitlab");

  // Build redirect_uri dynamically from API_BASE_URL
  const baseUrl = getBaseUrl(event);
  const redirectUri = `${baseUrl}callback?provider=${provider}`;

  // Build the authorization URL
  const params = new URLSearchParams({
    client_id: oauthConfig.client.id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: scopes[provider as "github" | "gitlab"],
    state,
  });

  const authUrl = `${oauthConfig.auth.tokenHost}${oauthConfig.auth.authorizePath}?${params.toString()}`;

  return {
    statusCode: 302,
    headers: {
      Location: authUrl,
    },
    body: "",
  };
};
