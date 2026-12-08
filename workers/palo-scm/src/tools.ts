import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { validatePath } from "@ai-studio/shared";
import { ScmClient } from "./client";
import { RESOURCE_TYPES, canonicalType, resource } from "./resources";

const out = (v: unknown, isError = false) => ({ content: [{ type: "text" as const, text: JSON.stringify(v) }], isError });
const guard = <A>(fn: (a: A) => Promise<any>) => async (a: A) => {
  try { return await fn(a); }
  catch (e) { return { content: [{ type: "text" as const, text: `Error: ${(e as Error).message}` }], isError: true }; }
};

const type = z.string().describe(`Resource type: ${RESOURCE_TYPES.join(", ")} (plural endpoint names like "addresses" also accepted)`);
const folder = z.string().optional().describe('SCM folder; defaults to "Migration" (or the X-SCM-FOLDER header). Not used for folder/snippet types.');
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
    inputSchema: { type, folder, snippet, position, name: z.string().optional().describe("Exact name lookup"), names: z.array(z.string()).optional().describe("Exact-name lookups (required for application, which cannot be listed in full)") },
  }, guard(async (a: any) => {
    const q = client.scope(a.type, a.folder, a.snippet, a.position);
    const r = a.names?.length ? await client.getByNames(a.type, q, a.names) : await client.listAll(a.type, q, a.name);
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
    let body = a.payload;
    // Python server: a zone without "network" gets an empty layer3 network.
    if (canonicalType(a.type) === "zone" && !("network" in body)) body = { ...body, network: { layer3: [] } };
    const res = await client.request("POST", resource(a.type).path, client.scope(a.type, a.folder, a.snippet, a.position), body);
    if (res.status === 409) return out({ ok: true, already_exists: true, status_code: 409, data: res.data });
    return res.ok ? out({ ok: true, status_code: res.status, data: res.data }) : fail(res.status, res.data);
  }));

  server.registerTool("scm_update", {
    description: "Update a resource by id (PUT). security-rule: merge=true (default) reads the current rule, drops id/folder/snippet/device/policy_type, overlays the payload, then PUTs. All other types (including nat-rule) are a full PUT with no merge; send the whole object (nat-rule: include disabled; the source docstring says patch but it is a PUT). security-rule merge: a non-200 read returns that status with step read current rule and sends nothing.",
    inputSchema: { type, id: z.string(), payload, merge: z.boolean().default(true).describe("security-rule only") },
  }, guard(async (a: any) => {
    assertWritable(a.type);
    const path = `${resource(a.type).path}/${encodeURIComponent(a.id)}`;
    let body: Record<string, unknown> = a.payload;
    if (a.merge && canonicalType(a.type) === "security-rule") {
      const cur = await client.request("GET", path);
      if (!cur.ok) return fail(cur.status, cur.data, { step: "read current rule" });
      const current = { ...(cur.data as Record<string, unknown>) };
      for (const k of ["id", "folder", "snippet", "device", "policy_type"]) delete current[k];
      body = { ...current, ...a.payload };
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

  // import_config: same keys, order and counting as the Python scm_import_all / import_config.
  const ORDER: [string, string][] = [
    ["address_objects", "address"], ["address_groups", "address-group"],
    ["service_objects", "service"], ["service_groups", "service-group"],
    ["security_rules", "security-rule"], ["nat_rules", "nat-rule"],
  ];
  const MAX_IMPORT_CALLS = 900; // Workers allow ~1000 subrequests per invocation
  server.registerTool("scm_import_config", {
    description: "Bulk-create from a converted config JSON with keys address_objects, address_groups, service_objects, service_groups, security_rules, nat_rules (processed in that order, items in file order). 200/201 = created, 409 = skipped, anything else = failed. Payloads are sent unchanged. Candidate config only. Large imports: split with `only`.",
    inputSchema: {
      config: z.record(z.string(), z.unknown()).describe("Parsed config JSON object"),
      folder: z.string().optional().describe('Folder for every object; defaults to "Migration" (or X-SCM-FOLDER)'),
      only: z.string().default("").describe("Comma-separated subset of the config keys; empty = all. Unknown names are ignored."),
      position: z.enum(["pre", "post"]).default("pre").describe("Applies to security and NAT rules"),
      dry_run: z.boolean().default(false).describe("No API writes; only checks each item has a name"),
    },
  }, guard(async (a: any) => {
    const wanted = String(a.only ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    const scope = wanted.length ? wanted : ORDER.map((o) => o[0]);
    const todo = ORDER.filter(([k]) => scope.includes(k));
    const count = todo.reduce((n, [k]) => n + (Array.isArray(a.config[k]) ? a.config[k].length : 0), 0);
    if (!a.dry_run && count > MAX_IMPORT_CALLS) throw new Error(`${count} items exceeds the per-request limit of ${MAX_IMPORT_CALLS}; split the import with "only"`);
    const results: Record<string, unknown> = {};
    for (const [key, t] of ORDER) {
      if (!scope.includes(key)) { results[key] = "skipped"; continue; }
      const items = a.config[key] ?? [];
      if (!Array.isArray(items)) throw new Error(`config.${key} must be an array`);
      let created = 0, skipped = 0, failed = 0;
      const errors: string[] = [];
      for (const item of items as any[]) {
        const name = item?.name;
        if (a.dry_run) {
          if (name) created++; else { failed++; errors.push(`Missing name: ${JSON.stringify(item)}`); }
          continue;
        }
        try {
          const res = await client.request("POST", resource(t).path, client.scope(t, a.folder, undefined, a.position), item);
          if (res.status === 200 || res.status === 201) created++;
          else if (res.status === 409) skipped++;
          else { failed++; errors.push(`${name}: ${res.status} ${JSON.stringify(res.data)}`); }
        } catch (e) { failed++; errors.push(`${name}: ${(e as Error).message}`); }
      }
      results[key] = { created, skipped, failed, errors: errors.slice(0, 10) };
    }
    return out({ dry_run: a.dry_run, scope, results });
  }));
}
