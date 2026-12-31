import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fetchWithRetry, readCapped } from "./http";
import { validatePath } from "./paths";

/** A vendor backend: how to turn (method, path, body) into an authenticated upstream call. */
/** Read a credential header (case-insensitive). Returns undefined if absent. Never log the value. */
export function credentialHeader(request: Request, name: string): string | undefined {
  return request.headers.get(name)?.trim() || undefined;
}

/** Normalise a user-supplied base URL like the Python containers: add https://, strip trailing slash. */
export function normalizeBaseUrl(raw: string): string {
  let u = raw.trim().replace(/\/+$/, "");
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(u)) u = `https://${u}`;
  const parsed = new URL(u);
  if (parsed.protocol !== "https:") throw new Error("base URL must be https");
  return u.replace(/\/+$/, "");
}

export interface ApiBackend {
  /** Base URL, or a function of the optional `api` selector (for vendors with several APIs, e.g. Jamf pro/classic). */
  baseUrl: string | ((api?: string) => string);
  /** If set, tools gain an `api` parameter limited to these names. */
  apis?: [string, ...string[]];
  /** Headers for this request only (built from per-request credentials). Never log these. */
  headers: () => Promise<Record<string, string>> | Record<string, string>;
  maxResponseBytes?: number;
  /** Optional guard: throw to refuse a method + path (endpoint allowlist). */
  check?: (method: string, pathname: string) => void;
}

const pathSchema = z.string().describe("API path starting with /, e.g. /v1/things. Not a full URL.");
const querySchema = z.record(z.string(), z.string()).optional().describe("Query string parameters");
const bodySchema = z.unknown().optional().describe("JSON request body, or a raw string (e.g. XML) sent as-is");

async function call(b: ApiBackend, method: string, path: string, query?: Record<string, string>, body?: unknown, api?: string) {
  const p = validatePath(path);
  b.check?.(method, new URL(`https://x${p}`).pathname);
  if (api !== undefined && !(b.apis as string[] | undefined ?? []).includes(api)) throw new Error(`unknown api "${api}"; use ${(b.apis ?? []).join(" | ")}`);
  const base = typeof b.baseUrl === "function" ? b.baseUrl(api) : b.baseUrl;
  const url = new URL(base.replace(/\/$/, "") + p);
  for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);
  const headers = { accept: "application/json", ...(await b.headers()) } as Record<string, string>;
  // A string body is sent as-is (e.g. XML for Jamf Classic); anything else is JSON.
  const raw = typeof body === "string";
  if (body !== undefined) headers["content-type"] = raw ? (body.trimStart().startsWith("<") ? "application/xml" : "text/plain") : "application/json";
  const res = await fetchWithRetry(url.toString(), {
    method,
    headers,
    body: body === undefined ? undefined : raw ? (body as string) : JSON.stringify(body),
  });
  const { text, truncated } = await readCapped(res, b.maxResponseBytes);
  let data: unknown = text;
  if (!truncated) { try { data = JSON.parse(text); } catch { /* leave as text */ } }
  const ok = [200, 201, 202, 204].includes(res.status);
  // Same envelope the Python containers return: {ok, status_code, path, data|error}
  const result = ok
    ? { ok, status_code: res.status, path, data, ...(truncated ? { truncated } : {}) }
    : { ok, status_code: res.status, path, error: `API returned ${res.status}: ${text.slice(0, 500)}`, data };
  return { content: [{ type: "text" as const, text: JSON.stringify(result) }], isError: !ok };
}

const guard = <A>(fn: (a: A) => Promise<any>) => async (a: A) => {
  try { return await fn(a); }
  catch (e) { return { content: [{ type: "text" as const, text: `Error: ${(e as Error).message}` }], isError: true }; }
};

/**
 * Register the generic tools: <prefix>_list, _get, _create, _update, _delete, _api_request.
 * Agent skills teach paths and payloads; code only handles auth, validation, retries, size caps.
 */
export function registerCrudTools(server: McpServer, prefix: string, backend: ApiBackend) {
  const apiField: { api?: z.ZodOptional<z.ZodString> } = backend.apis
    ? { api: z.string().optional().describe(`Which API to call: ${backend.apis.join(" | ")} (default ${backend.apis[0]})`) }
    : {};
  server.registerTool(`${prefix}_list`, {
    description: "List resources (GET) at an API path.",
    inputSchema: { path: pathSchema, query: querySchema, ...apiField },
  }, guard(({ path, query, api }: any) => call(backend, "GET", path, query, undefined, api)));
  server.registerTool(`${prefix}_get`, {
    description: "Get one resource (GET) at an API path.",
    inputSchema: { path: pathSchema, query: querySchema, ...apiField },
  }, guard(({ path, query, api }: any) => call(backend, "GET", path, query, undefined, api)));
  server.registerTool(`${prefix}_create`, {
    description: "Create a resource (POST) at an API path.",
    inputSchema: { path: pathSchema, body: bodySchema, ...apiField },
  }, guard(({ path, body, api }: any) => call(backend, "POST", path, undefined, body, api)));
  server.registerTool(`${prefix}_update`, {
    description: "Update a resource (PUT) at an API path.",
    inputSchema: { path: pathSchema, body: bodySchema, ...apiField },
  }, guard(({ path, body, api }: any) => call(backend, "PUT", path, undefined, body, api)));
  server.registerTool(`${prefix}_delete`, {
    description: "Delete a resource (DELETE) at an API path.",
    inputSchema: { path: pathSchema, ...apiField },
  }, guard(({ path, api }: any) => call(backend, "DELETE", path, undefined, undefined, api)));
  server.registerTool(`${prefix}_api_request`, {
    description: "Raw API call for anything the other tools don't cover (e.g. PATCH).",
    inputSchema: {
      method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
      path: pathSchema, query: querySchema, body: bodySchema, ...apiField,
    },
  }, guard(({ method, path, query, body, api }: any) => call(backend, method, path, query, body, api)));
}
