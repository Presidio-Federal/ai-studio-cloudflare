import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpHandler } from "agents/mcp";
import { authenticate, type AuthEnv } from "@ai-studio/shared";
import { NexthinkClient, readCreds } from "./client";
import { registerNexthinkTools } from "./tools";

type Env = AuthEnv;

/**
 * Built per request. Credentials come from the connector's X-NEXTHINK-* headers,
 * are used only inside this request, and are never stored or logged.
 * Creds are read lazily so tools/list works without them.
 */
function buildServer(request: Request) {
  const server = new McpServer({ name: "nexthink", version: "0.1.0" });
  let client: NexthinkClient | undefined;
  const lazy = new Proxy({} as NexthinkClient, {
    get: (_t, prop) => {
      client ??= new NexthinkClient(readCreds(request));
      const v = (client as any)[prop];
      return typeof v === "function" ? v.bind(client) : v;
    },
  });
  registerNexthinkTools(server, lazy);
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
