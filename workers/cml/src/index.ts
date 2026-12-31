import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpHandler } from "agents/mcp";
import { authenticateAccess, registerCrudTools } from "@ai-studio/shared";
import { cmlBackend, type CmlEnv } from "./client";

/**
 * Built per request. The user's CML credentials arrive as X-CML-* headers,
 * are used only inside this request, and are never stored or logged.
 * They are read lazily so tools/list works without them.
 */
function buildServer(request: Request, env: CmlEnv) {
  const server = new McpServer({ name: "cml", version: "0.1.0" });
  registerCrudTools(server, "cml", cmlBackend(request, env));
  return server;
}

export default {
  async fetch(request: Request, env: CmlEnv, ctx: ExecutionContext): Promise<Response> {
    if (new URL(request.url).pathname !== "/mcp") return new Response("Not found", { status: 404 });
    const auth = await authenticateAccess(request, env);
    if ("response" in auth) return auth.response;
    return createMcpHandler(buildServer(request, env))(request, env, ctx);
  },
} satisfies ExportedHandler<CmlEnv>;
