import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { validatePath } from "@ai-studio/shared";
import { ScmClient } from "./client";
import { RESOURCE_TYPES, resource } from "./resources";

const out = (v: unknown, isError = false) => ({ content: [{ type: "text" as const, text: JSON.stringify(v) }], isError });
const guard = <A>(fn: (a: A) => Promise<any>) => async (a: A) => {
  try { return await fn(a); }
  catch (e) { return { content: [{ type: "text" as const, text: `Error: ${(e as Error).message}` }], isError: true }; }
};

const type = z.enum(RESOURCE_TYPES).describe("Resource type, e.g. address, security-rule, zone");
const folder = z.string().optional().describe("SCM folder (required except for folder/snippet types)");
const snippet = z.string().optional().describe("Zones only: use a snippet instead of a folder");
const position = z.enum(["pre", "post"]).optional().describe("Rules only: pre (default) or post rulebase");
const payload = z.record(z.string(), z.unknown()).describe("Resource JSON body; see the palo-scm skill for field shapes");

const fail = (status: number, data: unknown, extra: object = {}) => out({ ok: false, status_code: status, error: `SCM returned ${status}`, data, ...extra }, true);

function assertWritable(t: string) {
  if (resource(t).readOnly) throw new Error(`type "${t}" is read-only`);
}

export function registerScmTools(server: McpServer, client: ScmClient) {
  server.registerTool("scm_list", {
    description: "List resources of a type in a folder (all pages). Optional exact name filter. Reads candidate config.",
    inputSchema: { type, folder, snippet, position, name: z.string().optional().describe("Exact name lookup") },
  }, guard(async (a: any) => {
    const r = await client.listAll(a.type, client.scope(a.type, a.folder, a.snippet, a.position), a.name);
    if (!r.ok) return fail(r.status, r.data, { partial_count: r.items.length });
    return out({ ok: true, count: r.items.length, data: r.items });
  }));

  server.registerTool("scm_get", {
    description: "Get one resource by id or exact name.",
    inputSchema: { type, folder, snippet, position, id: z.string().optional(), name: z.string().optional() },
  }, guard(async (a: any) => {
    if (!a.id === !a.name) throw new Error("provide exactly one of id or name");
    const r = resource(a.type);
    if (a.id) {
      const res = await client.request("GET", `${r.path}/${encodeURIComponent(a.id)}`);
      return res.ok ? out({ ok: true, data: res.data }) : fail(res.status, res.data);
    }
    const l = await client.listAll(a.type, client.scope(a.type, a.folder, a.snippet, a.position), a.name);
    if (!l.ok) return fail(l.status, l.data);
    const hit = l.items.find((i: any) => i.name === a.name);
    return hit ? out({ ok: true, data: hit }) : out({ ok: false, status_code: 404, error: `${a.type} "${a.name}" not found` }, true);
  }));

  server.registerTool("scm_create", {
    description: "Create a resource in candidate config (no commit/push). HTTP 409 is reported as already_exists, not an error.",
    inputSchema: { type, folder, snippet, position, payload },
  }, guard(async (a: any) => {
    assertWritable(a.type);
    const res = await client.request("POST", resource(a.type).path, client.scope(a.type, a.folder, a.snippet, a.position), a.payload);
    if (res.status === 409) return out({ ok: true, already_exists: true, status_code: 409, data: res.data });
    return res.ok ? out({ ok: true, status_code: res.status, data: res.data }) : fail(res.status, res.data);
  }));

  server.registerTool("scm_update", {
    description: "Update a resource by id (PUT). With merge=true (default) the payload is overlaid on the current object first, so partial payloads are safe.",
    inputSchema: { type, id: z.string(), payload, merge: z.boolean().default(true) },
  }, guard(async (a: any) => {
    assertWritable(a.type);
    const path = `${resource(a.type).path}/${encodeURIComponent(a.id)}`;
    let body: Record<string, unknown> = a.payload;
    if (a.merge) {
      const cur = await client.request("GET", path);
      if (!cur.ok) return fail(cur.status, cur.data, { step: "read current" });
      body = { ...(cur.data as Record<string, unknown>), ...a.payload };
    }
    const res = await client.request("PUT", path, undefined, body);
    return res.ok ? out({ ok: true, status_code: res.status, data: res.data }) : fail(res.status, res.data);
  }));

  server.registerTool("scm_delete", {
    description: "Delete a resource by id from candidate config.",
    inputSchema: { type, id: z.string() },
  }, guard(async (a: any) => {
    assertWritable(a.type);
    const res = await client.request("DELETE", `${resource(a.type).path}/${encodeURIComponent(a.id)}`);
    return res.ok ? out({ ok: true, status_code: res.status, data: res.data }) : fail(res.status, res.data);
  }));

  server.registerTool("scm_api_request", {
    description: "Escape hatch: raw call to the SCM API for paths under /config/ (e.g. snippet association). Never push or commit.",
    inputSchema: {
      method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
      path: z.string().describe("Path starting with /config/"),
      query: z.record(z.string(), z.string()).optional(),
      body: z.unknown().optional(),
    },
  }, guard(async (a: any) => {
    const p = validatePath(a.path);
    if (!p.startsWith("/config/")) throw new Error("path must start with /config/");
    if (/\/(config-versions|jobs)\b|candidate:push|:push/i.test(p)) throw new Error("push/commit endpoints are not allowed");
    const res = await client.request(a.method, p, a.query, a.body);
    return res.ok ? out({ ok: true, status_code: res.status, data: res.data }) : fail(res.status, res.data);
  }));

  // import_config: config JSON key -> resource type, in dependency order.
  const ORDER: [string, string][] = [
    ["address_objects", "address"], ["service_objects", "service"],
    ["address_groups", "address-group"], ["service_groups", "service-group"],
    ["security_rules", "security-rule"], ["nat_rules", "nat-rule"],
  ];
  server.registerTool("scm_import_config", {
    description: "Bulk-create objects, then groups, then rules from a config JSON: {address_objects, service_objects, address_groups, service_groups, security_rules, nat_rules}, each an array of payloads (optional per-item `folder`). Existing items (409) are skipped. Candidate config only.",
    inputSchema: {
      config: z.record(z.string(), z.unknown()),
      folder: z.string().describe("Default folder for items without their own"),
      only: z.array(z.enum(ORDER.map((o) => o[0]) as [string, ...string[]])).optional().describe("Limit to these config keys"),
      position: z.enum(["pre", "post"]).default("pre"),
      dry_run: z.boolean().default(false).describe("Validate only; create nothing"),
    },
  }, guard(async (a: any) => {
    const summary: Record<string, { total: number; created: number; skipped: number; failed: number; errors: unknown[] }> = {};
    for (const [key, t] of ORDER) {
      if (a.only?.length && !a.only.includes(key)) continue;
      const items = a.config[key];
      if (items === undefined) continue;
      if (!Array.isArray(items)) throw new Error(`config.${key} must be an array`);
      const s = (summary[key] = { total: items.length, created: 0, skipped: 0, failed: 0, errors: [] as unknown[] });
      for (const [i, raw] of items.entries()) {
        const { folder: itemFolder, ...body } = (raw ?? {}) as Record<string, unknown>;
        const name = body.name;
        if (typeof name !== "string" || !name) { s.failed++; s.errors.push({ index: i, error: "missing name" }); continue; }
        const f = (itemFolder as string | undefined) || a.folder;
        if (a.dry_run) { s.created++; continue; }
        const res = await client.request("POST", resource(t).path, client.scope(t, f, undefined, a.position), body);
        if (res.status === 409) s.skipped++;
        else if (res.ok) s.created++;
        else { s.failed++; s.errors.push({ index: i, name, status_code: res.status, data: res.data }); }
      }
    }
    return out({ ok: Object.values(summary).every((s) => s.failed === 0), dry_run: a.dry_run, summary });
  }));
}
