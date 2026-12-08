# palo-scm

Remote MCP Worker for Palo Alto Strata Cloud Manager (SCM), replacing the Python `scm_mcp_server.py`.
Tools: `scm_list`, `scm_get`, `scm_create`, `scm_update`, `scm_delete`, `scm_api_request`, `scm_import_config`.
Candidate config only: there is no commit or push tool, and `scm_api_request` refuses push endpoints.
Field shapes and usage guidance live in [`skills/palo-scm/SKILL.md`](skills/palo-scm/SKILL.md).

## Local dev
```bash
npm install            # repo root
cd workers/palo-scm && npx wrangler dev
```

## Cloudflare Workers Builds
Path = `/workers/palo-scm`. No Cloudflare Access.
`ENTRA_AUDIENCES` in `wrangler.jsonc` is copied from `jamf`; set it to this Worker's own Entra app registration before deploying.

## AI Studio connector
- URL: `https://<worker>.workers.dev/mcp`, Sign-in = Presidio AD
- Header fields: `X-SCM-TSG-ID`, `X-SCM-CLIENT-ID`, `X-SCM-CLIENT-SECRET`, optional `X-SCM-FOLDER` (default folder, otherwise "Migration")

Credentials are read per request and exchanged for an SCM OAuth2 token (scope `tsg_id:<id>`), cached in memory until 120s before expiry, with one retry on 401. They are never stored or logged.
