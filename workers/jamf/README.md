# jamf

Remote MCP Worker for Jamf Pro, replacing the Python `jamf-mcp` container.
Generic tools only: `jamf_list`, `jamf_get`, `jamf_create`, `jamf_update`, `jamf_delete`, `jamf_api_request`.
Each takes a `path` (starts with `/`) and optional `query`/`body`, plus `api`: `pro` (default, `/api`) or `classic` (`/JSSResource`, XML bodies as raw strings).
Agent skills teach the paths and payloads: [`skills/jamf/SKILL.md`](skills/jamf/SKILL.md).

## Local dev
```bash
npm install            # repo root
cd workers/jamf && npx wrangler dev
```

## Cloudflare Workers Builds
Path = `/workers/jamf`. No Cloudflare Access.

## AI Studio connector
- URL: `https://<worker>.workers.dev/mcp`, Sign-in = Presidio AD
- Header fields: `X-JAMF-URL` (Pro API root, e.g. `https://acme.jamfcloud.com/api`), `X-JAMF-CLIENT-ID`, `X-JAMF-CLIENT-SECRET`

Credentials are read per request, exchanged for a short-lived Jamf OAuth token (cached in memory only), never stored or logged.
