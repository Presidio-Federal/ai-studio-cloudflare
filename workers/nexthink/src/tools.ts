import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { validatePath } from "@ai-studio/shared";
import type { NexthinkClient } from "./client";

/** Port of the 9 Python tools (tools/*.py) plus a GET-only api_request. Guards are enforced here, not only in the skill. */

const MAX_OUT = 200_000; // chars; Python had no cap, this protects the agent's context
const out = (v: any) => {
  let text = JSON.stringify(v);
  if (text.length > MAX_OUT) {
    text = JSON.stringify({
      ok: v?.ok ?? true, truncated: true,
      note: `response was ${text.length} chars and was cut at ${MAX_OUT}; narrow the query`,
      partial: text.slice(0, MAX_OUT),
    });
  }
  return { content: [{ type: "text" as const, text }], isError: v?.ok === false };
};
const guard = <A>(fn: (a: A) => Promise<any>) => async (a: A) => {
  try { return out(await fn(a)); }
  catch (e) { return out({ ok: false, error: (e as Error).message }); } // same envelope as server.py's except block
};

const trim = (s: unknown) => (typeof s === "string" ? s : "").trim();
const strList = (l?: string[]) => (l ?? []).filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim());
const strMap = (m?: Record<string, unknown>) => Object.fromEntries(Object.entries(m ?? {}).map(([k, v]) => [String(k), String(v)]));
const pyStr = (v: unknown) => (v ? String(v) : ""); // python: str(x or "")

// ---------------------------------------------------------------------------
const QUERY_ID = /^#[a-z0-9_]{2,255}$/;
const MAX_DEVICES = 100;
const MAX_TARGETS = 100;
const MAX_USERS = 100;
const DEFAULT_EXPIRES_MINUTES = 10080;
const ENRICH_MAX_OBJECTS = 100;
const IDENTIFICATION_NAMES = new Set([
  "device/device/name", "device/device/uid", "user/user/sid", "user/user/uid",
  "user/user/upn", "binary/binary/uid", "package/package/uid",
]);
const FIELD_PREFIXES = [
  "device/device/configuration_tag", "device/device/virtualization/", "device/device/#",
  "user/user/ad/", "user/user/#", "user/user/organization/#", "binary/binary/#", "package/package/#",
];
const fieldAllowed = (n: string) => FIELD_PREFIXES.some((p) => n === p || n.startsWith(p));

function summarizeAction(a: any, describe: boolean) {
  const script = a.scriptInfo || {}, targeting = a.targeting || {};
  const inputs = script.inputs || [], outputs = script.outputs || [];
  const base = {
    id: a.id, uuid: a.uuid, name: a.name, description: a.description,
    purpose: a.purpose || [], origin: a.origin,
    api_enabled: describe ? Boolean(targeting.apiEnabled) : targeting.apiEnabled,
    manual_enabled: targeting.manualEnabled, workflow_enabled: targeting.workflowEnabled,
    windows: script.hasScriptWindows, macos: script.hasScriptMacOs,
    run_as: script.runAs, timeout_seconds: script.timeoutSeconds,
  };
  if (!describe) {
    return { ...base,
      input_names: inputs.filter((i: any) => i && typeof i === "object").map((i: any) => i.name),
      output_names: outputs.filter((i: any) => i && typeof i === "object").map((i: any) => i.name) };
  }
  return { ...base, inputs, outputs, remediation: (a.purpose || []).includes("REMEDIATION") };
}

function triggerNames(w: any): string[] {
  const t = w.triggerMethods;
  if (t && typeof t === "object" && !Array.isArray(t)) return Object.entries(t).filter(([, v]) => v).map(([k]) => k);
  return Array.isArray(t) ? t : [];
}
const summarizeWorkflow = (w: any) => ({
  id: w.id, uuid: w.uuid, name: w.name, description: w.description, status: w.status, triggers: triggerNames(w),
});

// ---------------------------------------------------------------------------
export function registerNexthinkTools(server: McpServer, c: NexthinkClient) {
  server.registerTool("nexthink_nql_execute", {
    description:
      "Run a saved Nexthink NQL API query by its query id and return the rows. " +
      "The query must already exist in Administration > NQL API queries. " +
      "query_id starts with # and uses lowercase letters, digits, and underscores. " +
      "parameters is a map of placeholder names without the leading $. " +
      'Pass "*" to match every value on a string equality filter. ' +
      "Uses POST /api/v2/nql/execute, which returns at most 1,000 rows. " +
      "Query ids and their parameters are documented in the nexthink skill. " +
      "Do not invent NQL. This tool cannot create or list saved queries.",
    inputSchema: { query_id: z.string(), parameters: z.record(z.string(), z.unknown()).optional() },
  }, guard(async ({ query_id, parameters }: any) => {
    const qid = trim(query_id);
    if (!QUERY_ID.test(qid)) {
      return { ok: false, error: "query_id must match # followed by 2-255 lowercase letters, digits, or underscores. Example: #mcp_device_lookup.", query_id: qid };
    }
    const body: any = { queryId: qid };
    if (parameters && Object.keys(parameters).length) body.parameters = Object.fromEntries(Object.entries(parameters).map(([k, v]) => [String(k), v]));
    const r = await c.request("POST", "/api/v2/nql/execute", undefined, body);
    if (!r.ok) return { ...r, query_id: qid };
    const p = r.data && typeof r.data === "object" && !Array.isArray(r.data) ? r.data : {};
    const data = p.data;
    let rows = p.rows ?? null;
    if (rows === null && Array.isArray(data)) rows = data.length;
    return {
      ok: true, query_id: p.queryId ?? qid, executed_query: p.executedQuery ?? null, rows,
      execution_date_time: p.executionDateTime ?? null, data: Array.isArray(data) ? data : [],
    };
  }));

  server.registerTool("nexthink_list_remote_actions", {
    description:
      "List Nexthink remote actions and a short configuration summary. " +
      "purpose defaults to DATA_COLLECTION, which is the diagnostic set. " +
      "Pass purpose=REMEDIATION for fix actions, or purpose=ALL for every action. " +
      "Each item includes the NQL id, purpose, API eligibility, platforms, and input and output names. " +
      "Use nexthink_describe_remote_action before executing one. " +
      "An action with api_enabled false cannot be executed.",
    inputSchema: { purpose: z.string().default("DATA_COLLECTION") },
  }, guard(async ({ purpose }: any) => {
    const r = await c.request("GET", "/api/v1/act/remote-action");
    if (!r.ok) return r;
    const actions = Array.isArray(r.data) ? r.data : [];
    const wanted = (purpose || "DATA_COLLECTION").trim().toUpperCase();
    const list = actions
      .filter((a: any) => a && typeof a === "object" && (wanted === "ALL" || wanted === "*" || (a.purpose || []).includes(wanted)))
      .map((a: any) => summarizeAction(a, false));
    return { ok: true, purpose_filter: wanted, count: list.length, actions: list };
  }));

  server.registerTool("nexthink_describe_remote_action", {
    description:
      "Inspect one Nexthink remote action by the id returned from nexthink_list_remote_actions. " +
      "Returns purpose, API eligibility, supported platforms, run-as, timeout, and the full input and output definitions.",
    inputSchema: { remote_action_id: z.string() },
  }, guard(async ({ remote_action_id }: any) => {
    const id = trim(remote_action_id);
    if (!id) return { ok: false, error: "remote_action_id is required. Use nexthink_list_remote_actions to find one." };
    const r = await c.request("GET", "/api/v1/act/remote-action/details", { "nql-id": id });
    if (!r.ok) return { ...r, remote_action_id: id };
    if (!r.data || typeof r.data !== "object" || Array.isArray(r.data)) return { ok: false, error: "Remote action details were not an object", remote_action_id: id };
    return { ok: true, action: summarizeAction(r.data, true) };
  }));

  server.registerTool("nexthink_execute_remote_action", {
    description:
      "Execute a Nexthink remote action on Collector UIDs from device.collector.uid. " +
      "The action must have API targeting enabled. " +
      "DATA_COLLECTION actions can run when the user asked for that diagnostic. " +
      "REMEDIATION actions are refused unless approved=true after the user confirms the fix. " +
      "devices accepts at most 100 Collector UIDs. " +
      "Returns request_id. Read the result with nexthink_nql_execute query #mcp_remote_action_result.",
    inputSchema: {
      remote_action_id: z.string(), devices: z.array(z.string()),
      params: z.record(z.string(), z.string()).optional(),
      approved: z.boolean().default(false),
      expires_in_minutes: z.number().int().optional(),
      reason: z.string().optional(),
    },
  }, guard(async ({ remote_action_id, devices, params, approved, expires_in_minutes, reason }: any) => {
    const id = trim(remote_action_id);
    const ids = strList(devices);
    if (!id) return { ok: false, error: "remote_action_id is required." };
    if (!ids.length) return { ok: false, error: "devices must contain at least one Collector UID from device.collector.uid." };
    if (ids.length > MAX_DEVICES) return { ok: false, error: `devices is limited to ${MAX_DEVICES} Collector UIDs per call.`, remote_action_id: id };

    // Guard check uses the action's own details, as in Python.
    const d = await c.request("GET", "/api/v1/act/remote-action/details", { "nql-id": id });
    if (!d.ok) return { ...d, remote_action_id: id };
    const action = d.data && typeof d.data === "object" && !Array.isArray(d.data) ? d.data : {};
    const purpose = action.purpose || [];
    if (!(action.targeting || {}).apiEnabled) {
      return { ok: false, error: `Remote action ${id} is not enabled for the API. Turn on API targeting in the remote action before executing it.`, remote_action_id: id, purpose };
    }
    if (purpose.includes("REMEDIATION") && !approved) {
      return {
        ok: false, approval_required: true,
        error: `${action.name || id} is a remediation action. Confirm with the user, then call again with approved=true.`,
        remote_action_id: id, name: action.name, purpose, devices: ids,
      };
    }
    const body: any = {
      remoteActionId: id, params: strMap(params), devices: ids,
      triggerInfo: { externalSource: "HaiNexthinkMCP", reason: (reason || "Triggered from the Nexthink MCP server").slice(0, 500) },
    };
    if (expires_in_minutes !== undefined && expires_in_minutes !== null) body.expiresInMinutes = expires_in_minutes;
    const r = await c.request("POST", "/api/v1/act/execute", undefined, body);
    if (!r.ok) return { ...r, remote_action_id: id };
    const p = r.data && typeof r.data === "object" && !Array.isArray(r.data) ? r.data : {};
    return {
      ok: true, remote_action_id: id, name: action.name, purpose, request_id: p.requestId,
      expires_in_minutes: p.expiresInMinutes, devices: ids,
      result_query: { tool: "nexthink_nql_execute", query_id: "#mcp_remote_action_result", parameters: { request_id: p.requestId, device_name: "*" } },
    };
  }));

  server.registerTool("nexthink_list_workflows", {
    description:
      "List Nexthink workflows that can be triggered. trigger_method defaults to API. active_only defaults to true. " +
      "Returns each workflow id, name, status, and trigger methods. Use the id with nexthink_describe_workflow. " +
      "An empty list means no API-enabled workflow exists yet.",
    inputSchema: { trigger_method: z.string().default("API"), active_only: z.boolean().default(true) },
  }, guard(async ({ trigger_method, active_only }: any) => {
    const method = (trigger_method || "API").trim().toUpperCase();
    const seen = new Set<unknown>();
    const workflows: any[] = [];
    const errors: string[] = [];
    for (const dependency of ["DEVICE", "USER", "USER_AND_DEVICE", "NONE"]) {
      const r = await c.request("GET", "/api/v1/workflows", { dependency, triggerMethod: method, fetchOnlyActiveWorkflows: String(active_only) });
      if (!r.ok) { errors.push(`${dependency}: ${r.error}`); continue; }
      for (const item of Array.isArray(r.data) ? r.data : []) {
        if (!item || typeof item !== "object") continue;
        const key = item.id || item.uuid || null;
        if (seen.has(key)) continue;
        seen.add(key);
        workflows.push({ ...summarizeWorkflow(item), dependency });
      }
    }
    const res: any = { ok: true, trigger_method: method, active_only, count: workflows.length, workflows };
    if (errors.length && !workflows.length) { res.ok = false; res.error = errors.join("; "); }
    else if (errors.length) res.partial_errors = errors;
    return res;
  }));

  server.registerTool("nexthink_describe_workflow", {
    description:
      "Inspect one Nexthink workflow by the id from nexthink_list_workflows. " +
      "Returns name, status, triggers, and the configuration payload, including required inputs.",
    inputSchema: { workflow_id: z.string() },
  }, guard(async ({ workflow_id }: any) => {
    const id = trim(workflow_id);
    if (!id) return { ok: false, error: "workflow_id is required. Use nexthink_list_workflows to find one." };
    const r = await c.request("GET", "/api/v1/workflows/details", { nqlId: id });
    if (!r.ok) return { ...r, workflow_id: id };
    const p = r.data;
    const w = Array.isArray(p) ? (p.length && p[0] && typeof p[0] === "object" ? p[0] : null) : p && typeof p === "object" ? p : null;
    if (!w || (typeof w === "object" && !Object.keys(w).length)) return { ok: false, error: "Workflow details were empty.", workflow_id: id };
    return { ok: true, workflow: { ...summarizeWorkflow(w), configuration: w } };
  }));

  server.registerTool("nexthink_trigger_workflow", {
    description:
      "Start a configured Nexthink workflow. " +
      "Provide at least one collector UID, device name, user SID, or user UPN. " +
      "Workflows can include remediation, so this refuses the call unless approved=true " +
      "after the user confirms the workflow and the targets. " +
      "Returns request_id. Read the outcome with nexthink_nql_execute query #mcp_workflow_result.",
    inputSchema: {
      workflow_id: z.string(),
      collector_uids: z.array(z.string()).optional(), device_names: z.array(z.string()).optional(),
      user_sids: z.array(z.string()).optional(), user_upns: z.array(z.string()).optional(),
      params: z.record(z.string(), z.string()).optional(),
      approved: z.boolean().default(false),
    },
  }, guard(async (a: any) => {
    const id = trim(a.workflow_id);
    if (!id) return { ok: false, error: "workflow_id is required." };
    const devices = [...strList(a.collector_uids).map((v) => ({ collectorUid: v })), ...strList(a.device_names).map((v) => ({ name: v }))];
    const users = [...strList(a.user_sids).map((v) => ({ sid: v })), ...strList(a.user_upns).map((v) => ({ upn: v }))];
    if (!devices.length && !users.length) return { ok: false, error: "Provide at least one collector UID, device name, user SID, or user UPN.", workflow_id: id };
    if (devices.length > MAX_TARGETS || users.length > MAX_TARGETS) return { ok: false, error: `At most ${MAX_TARGETS} devices and ${MAX_TARGETS} users per call.`, workflow_id: id };
    if (!a.approved) {
      return {
        ok: false, approval_required: true,
        error: "Workflows can include remediation. Confirm the workflow and targets with the user, then call again with approved=true.",
        workflow_id: id, devices, users,
      };
    }
    const r = await c.request("POST", "/api/v2/workflows/execute", undefined, { workflowId: id, devices, users, params: strMap(a.params) });
    if (!r.ok) return { ...r, workflow_id: id };
    const p = r.data && typeof r.data === "object" && !Array.isArray(r.data) ? r.data : {};
    return {
      ok: true, workflow_id: id, request_id: p.requestUuid, execution_ids: p.executionsUuids || [],
      result_query: { tool: "nexthink_nql_execute", query_id: "#mcp_workflow_result", parameters: { request_id: p.requestUuid, workflow_id: id } },
    };
  }));

  server.registerTool("nexthink_trigger_campaign", {
    description:
      "Send a published Nexthink campaign to employees by user SID. " +
      "campaign_nql_id comes from the saved query #mcp_campaigns. user_sids come from user lookup. " +
      "parameters keys must match the campaign parameter ids exactly. " +
      "expires_in_minutes defaults to 10080 and must be from 1 to 525600. " +
      "This is shown to employees, so the call is refused unless approved=true. " +
      "Returns one requestId per user. Read answers with nexthink_nql_execute query #mcp_campaign_responses.",
    inputSchema: {
      campaign_nql_id: z.string(), user_sids: z.array(z.string()),
      parameters: z.record(z.string(), z.string()).optional(),
      expires_in_minutes: z.number().int().default(DEFAULT_EXPIRES_MINUTES),
      approved: z.boolean().default(false),
    },
  }, guard(async (a: any) => {
    const id = trim(a.campaign_nql_id);
    const sids = strList(a.user_sids);
    if (!id) return { ok: false, error: "campaign_nql_id is required. Get it from #mcp_campaigns." };
    if (!sids.length) return { ok: false, error: "user_sids must contain at least one user.sid from nexthink user lookup." };
    if (sids.length > MAX_USERS) return { ok: false, error: `user_sids is limited to ${MAX_USERS} users per call.`, campaign_nql_id: id };
    const expires = a.expires_in_minutes;
    if (!Number.isInteger(expires)) return { ok: false, error: "expires_in_minutes must be an integer.", campaign_nql_id: id };
    if (expires < 1 || expires > 525600) return { ok: false, error: "expires_in_minutes must be between 1 and 525600.", campaign_nql_id: id };
    if (!a.approved) {
      return {
        ok: false, approval_required: true,
        error: "A campaign is shown to employees. Confirm the campaign and the user SIDs, then call again with approved=true.",
        campaign_nql_id: id, user_sids: sids, expires_in_minutes: expires,
      };
    }
    const r = await c.request("POST", "/api/v1/euf/campaign/trigger", undefined, {
      campaignNqlId: id, userSid: sids, expiresInMinutes: expires, parameters: strMap(a.parameters),
    });
    if (!r.ok) return { ...r, campaign_nql_id: id };
    const p = r.data && typeof r.data === "object" && !Array.isArray(r.data) ? r.data : {};
    return {
      ok: true, campaign_nql_id: id, requests: Array.isArray(p.requests) ? p.requests : [],
      result_query: {
        tool: "nexthink_nql_execute", query_id: "#mcp_campaign_responses",
        note: "Pass each requests[].requestId as request_id. Do not pass * for request_id. user_sid may be *.",
      },
    };
  }));

  server.registerTool("nexthink_enrich", {
    description:
      "Write external context into Nexthink inventory fields. " +
      "domain is a short source label such as servicenow. " +
      "Each enrichment identifies one object and sets one or more fields. " +
      "Identification name is device/device/name, device/device/uid, user/user/sid, " +
      "user/user/uid, user/user/upn, binary/binary/uid, or package/package/uid. " +
      "Field names are built-in ids such as user/user/ad/department or custom ids " +
      "like device/device/#nql_id. An empty string clears a field. " +
      "This writes inventory data, so the call is refused unless approved=true.",
    inputSchema: { domain: z.string(), enrichments: z.array(z.record(z.string(), z.unknown())), approved: z.boolean().default(false) },
  }, guard(async ({ domain, enrichments, approved }: any) => {
    const dom = trim(domain);
    if (!dom) return { ok: false, error: "domain is required. Use a short source label such as servicenow." };
    if (!enrichments?.length) return { ok: false, error: "enrichments must contain at least one object." };
    if (enrichments.length > ENRICH_MAX_OBJECTS) return { ok: false, error: `enrichments is limited to ${ENRICH_MAX_OBJECTS} objects per call.` };
    const cleaned: any[] = [];
    for (const [index, item] of enrichments.entries()) {
      if (!item || typeof item !== "object" || Array.isArray(item)) return { ok: false, error: `enrichments[${index}] must be an object.` };
      const ident: any = item.identification || [];
      const fields: any = item.fields || [];
      if (!Array.isArray(ident) || ident.length !== 1) return { ok: false, error: `enrichments[${index}].identification must be a list with one name and value.` };
      const identity = ident[0];
      if (!identity || typeof identity !== "object" || Array.isArray(identity)) return { ok: false, error: `enrichments[${index}].identification[0] must be an object.` };
      const idName = pyStr(identity.name).trim();
      const idValue = pyStr(identity.value).trim();
      if (!IDENTIFICATION_NAMES.has(idName)) return { ok: false, error: `identification name '${idName}' is not supported.`, allowed_identification: [...IDENTIFICATION_NAMES].sort() };
      if (!idValue) return { ok: false, error: `enrichments[${index}] identification value is empty.` };
      if (!Array.isArray(fields) || !fields.length) return { ok: false, error: `enrichments[${index}].fields must contain at least one field.` };
      const cf: any[] = [];
      for (const field of fields) {
        if (!field || typeof field !== "object" || Array.isArray(field)) return { ok: false, error: `enrichments[${index}] has a field that is not an object.` };
        const fname = pyStr(field.name).trim();
        if (!("value" in field)) return { ok: false, error: `field '${fname}' is missing a value. Use an empty string to clear it.` };
        if (!fieldAllowed(fname)) {
          return { ok: false, error: `field name '${fname}' is not a built-in enrichment field or a custom field id. Custom fields use object/object/#nql_id.` };
        }
        cf.push({ name: fname, value: field.value });
      }
      cleaned.push({ identification: [{ name: idName, value: idValue }], fields: cf });
    }
    if (!approved) {
      return { ok: false, approval_required: true, error: "Enrichment writes inventory data. Confirm the objects and values, then call again with approved=true.", domain: dom, object_count: cleaned.length };
    }
    const r = await c.request("POST", "/api/v1/enrichment/data/fields", undefined, { domain: dom, enrichments: cleaned });
    if (!r.ok) return { ...r, domain: dom };
    const p = r.data && typeof r.data === "object" && !Array.isArray(r.data) ? r.data : {};
    return { ok: true, domain: dom, object_count: cleaned.length, status: p.status, errors: p.errors || [] };
  }));

  // New in the Worker (not in the Python server): read-only escape hatch for GET endpoints under /api/.
  server.registerTool("nexthink_api_request", {
    description:
      "Read-only escape hatch: GET any Nexthink API path under /api/ not covered by the other tools. " +
      "Only GET is allowed. Writes go through the dedicated tools, which enforce approval. " +
      "Response is capped; narrow the request if truncated.",
    inputSchema: {
      method: z.literal("GET").default("GET"),
      path: z.string().describe("API path starting with /api/, e.g. /api/v1/workflows. Not a full URL."),
      query: z.record(z.string(), z.string()).optional(),
    },
  }, guard(async ({ method, path, query }: any) => {
    if (method && method !== "GET") return { ok: false, error: "Only GET is allowed. Use the dedicated tools for actions, workflows, campaigns and enrichment." };
    const p = validatePath(path);
    if (!p.startsWith("/api/")) return { ok: false, error: "path must start with /api/" };
    const r = await c.request("GET", p, query);
    return r.ok ? { ok: true, status_code: 200, path: p, data: r.data } : { ...r, path: p };
  }));
}
