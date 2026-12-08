import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpHandler } from "agents/mcp";
import { authenticate, type AuthEnv, type Identity } from "@ai-studio/shared";

type Env = AuthEnv;

/** Built per request so identity and credential headers never leak across requests. */
function buildServer(identity: Identity, testValue: string | null) {
  const server = new McpServer({ name: "test-echo", version: "0.1.0" });
  server.registerTool(
    "whoami",
    { description: "Return the validated token's name, email and oid, plus the X-Test-Value header." },
    async () => ({
      content: [{
        type: "text",
        text: JSON.stringify({ name: identity.name, email: identity.email, oid: identity.oid, testValue }, null, 2),
      }],
    }),
  );
  return server;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== "/mcp") return new Response("Not found", { status: 404 });

    const auth = await authenticate(request, env);
    if ("response" in auth) return auth.response;

    const server = buildServer(auth.identity, request.headers.get("x-test-value"));
    return createMcpHandler(server)(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
