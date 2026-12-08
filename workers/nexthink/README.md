# nexthink

Remote MCP Worker for the Nexthink Infinity (DEX) API, replacing the Python `nexthink-mcp` FastMCP server.

Tools (same names and behavior as the Python server): `nexthink_nql_execute`, `nexthink_list_remote_actions`, `nexthink_describe_remote_action`, `nexthink_execute_remote_action`, `nexthink_list_workflows`, `nexthink_describe_workflow`, `nexthink_trigger_workflow`, `nexthink_trigger_campaign`, `nexthink_enrich`.
New: `nexthink_api_request` (GET only, `/api/` paths).

Approval guards (`approved=true`) for remediation actions, workflows, campaigns and enrichment are enforced in code. Usage guidance and the saved-query catalog live in [`skills/nexthink/SKILL.md`](skills/nexthink/SKILL.md).

## Local dev
```bash
npm install            # repo root
cd workers/nexthink && npx wrangler dev
```

## Cloudflare Workers Builds
Project name `nexthink`, Path = `/workers/nexthink`, production branch `main`, deploy command `npx wrangler deploy`. No Cloudflare Access. Entra vars in `wrangler.jsonc` are the shared Presidio AD ones.

## AI Studio connector
- URL: `https://nexthink.nfr-us-presidio.workers.dev/mcp`, Sign-in = Presidio AD
- Header fields: `X-NEXTHINK-HOST`, `X-NEXTHINK-CLIENT-ID`, `X-NEXTHINK-SECRET-KEY`

Credentials are read per request and exchanged for an OAuth2 token (scope `service:integration`), cached in memory until 30 s before expiry. They are never stored or logged.
