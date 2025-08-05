import { APIGatewayEventRequestContextV2, APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { config } from "./lib/config";
import * as https from "https";
import * as querystring from "querystring";

export const handler = async (
  event: APIGatewayProxyEventV2,
  context: APIGatewayEventRequestContextV2
): Promise<APIGatewayProxyResultV2> => {
  try {
    if (!event.queryStringParameters) throw new Error(`Missing QueryParameters`);

    const provider = (event.queryStringParameters.provider || "github").toLowerCase();

    if (!["github", "gitlab"].includes(provider)) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Invalid provider" }),
      };
    }

    const { code } = event.queryStringParameters;

    if (!code) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Missing code" }),
      };
    }

    type Provider = "github" | "gitlab";
    const oauthConfig = config(provider as Provider);

    // Build redirect_uri dynamically from request event
    const baseUrl = getBaseUrl(event);
    const redirectUri = `${baseUrl}callback?provider=${provider}`;
    console.log("Event headers:", event.headers);
    console.log("Request context stage:", event.requestContext?.stage);

    // Prepare POST data for token exchange
    const postData =
      provider === "github"
        ? JSON.stringify({
            client_id: oauthConfig.client.id,
            client_secret: oauthConfig.client.secret,
            code,
            redirect_uri: redirectUri,
          })
        : querystring.stringify({
            client_id: oauthConfig.client.id,
            client_secret: oauthConfig.client.secret,
            code,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          });

    // GitHub expects application/json, GitLab expects application/x-www-form-urlencoded
    const contentType =
      provider === "github"
        ? "application/json"
        : "application/x-www-form-urlencoded";

    const tokenUrl = `${oauthConfig.auth.tokenHost}${oauthConfig.auth.tokenPath}`;

    // Exchange code for token
    const tokenResponse = await new Promise<any>((resolve, reject) => {
      const url = new URL(tokenUrl);
      const options = {
        method: "POST",
        hostname: url.hostname,
        path: url.pathname + url.search,
        headers: {
          "Content-Type": contentType,
          "Content-Length": Buffer.byteLength(postData),
          Accept: "application/json",
        },
      };

      const req = https.request(options, (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(e);
          }
        });
      });

      req.on("error", reject);
      req.write(postData);
      req.end();
    });

    // Return token to frontend
  return {
    statusCode: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
    body: `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Authorizing...</title>
          <script>
            (function() {
              const token = "${tokenResponse.access_token}";
              const status = "success";
              const provider = "${provider}";

              const receiveMessage = (message) => {
                window.opener.postMessage(
                  'authorization:' + provider + ':' + status + ':' + JSON.stringify({ token }),
                  '*'
                );
                window.removeEventListener("message", receiveMessage, false);
              };

              window.addEventListener("message", receiveMessage, false);
              window.opener.postMessage("authorizing:" + provider, "*");
            })();
          </script>
        </head>
        <body>
          <p>Authorizing Decap...</p>
        </body>
      </html>
    `
  };

  } catch (e) {
    return {
      statusCode: 200,
      body: getScript("error", { error: (e as any)?.message || "Unknown error" }),
      headers: { "Content-Type": "text/html; charset=utf-8" },
    };
  }
};

function getScript(mess: string, content: any) {
  return `<html><body><script>
  (function() {
    function receiveMessage(e) {
      window.opener.postMessage(
        'authorization:${mess}:${JSON.stringify(content)}',
        e.origin
      )
      window.removeEventListener("message",receiveMessage,false);
    }
    window.addEventListener("message", receiveMessage, false)
    window.opener.postMessage("authorizing", "*")
    })()
  </script></body></html>`;
}
function getBaseUrl(event: APIGatewayProxyEventV2) {
  const proto = event.headers["x-forwarded-proto"] || "https";
  const host = event.headers["host"] || event.requestContext?.domainName;
  const stage = event.requestContext?.stage ? `/${event.requestContext.stage}` : "";
  return `${proto}://${host}${stage}/`;
}
