import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpHandler } from "agents/mcp";
import {
  authenticate, clientCredentialsToken, credentialHeader, normalizeBaseUrl,
  registerCrudTools, type AuthEnv,
} from "@ai-studio/shared";

type Env = AuthEnv;

/**
 * Built per request. Credentials come from the connector's X-JAMF-* headers,
 * are used only inside this request, and are never stored or logged.
 * X-JAMF-URL is the Pro API root, e.g. https://acme.jamfcloud.com/api
 */
function buildServer(request: Request) {
  const server = new McpServer({ name: "jamf", version: "0.1.0" });

  registerCrudTools(server, "jamf", {
    apis: ["pro", "classic"],
    baseUrl: (api) => {
      const raw = credentialHeader(request, "x-jamf-url");
      if (!raw) throw new Error("X-JAMF-URL header is not configured on the connector");
      const pro = normalizeBaseUrl(raw);
      if (api !== "classic") return pro;
      // Classic API lives beside Pro: https://host/JSSResource
      return `${new URL(pro).origin}/JSSResource`;
    },
    headers: async () => {
      const url = credentialHeader(request, "x-jamf-url");
      const id = credentialHeader(request, "x-jamf-client-id");
      const secret = credentialHeader(request, "x-jamf-client-secret");
      if (!url) throw new Error("X-JAMF-URL header is not configured on the connector");
      if (!id) throw new Error("X-JAMF-CLIENT-ID header is not configured on the connector");
      if (!secret) throw new Error("X-JAMF-CLIENT-SECRET header is not configured on the connector");
      const token = await clientCredentialsToken(`${normalizeBaseUrl(url)}/v1/oauth/token`, id, secret);
      return { authorization: `Bearer ${token}`, "user-agent": "HaiJamfMCP/1.0 HaiModernNetworks" };
    },
  });
  return server;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (new URL(request.url).pathname !== "/mcp") return new Response("Not found", { status: 404 });
    const auth = await authenticate(request, env);
    if ("response" in auth) return auth.response;
    return createMcpHandler(buildServer(request))(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
