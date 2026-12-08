# test-echo

Smoke-test MCP Worker. One tool, `whoami`, returns the validated Entra ID token's
`name`, `email`, `oid` and the value of the `X-Test-Value` request header.

## Local dev

```bash
npm install            # from the repo root
cd workers/test-echo
npx wrangler dev       # serves http://localhost:8787/mcp
```

Requests need `Authorization: Bearer <Entra ID token>`; without one you get `401` with `WWW-Authenticate`.

## Cloudflare Workers Builds

Connect the repo and set **Path** (root directory) to `/workers/test-echo`.
Build and deploy commands can stay at their defaults. Do not enable Cloudflare Access.

## AI Studio connector

- URL: `https://<worker>.workers.dev/mcp`
- Sign-in: **Presidio AD**
- Header field: `X-Test-Value` (any string; echoed back by `whoami`)

## How auth works

AI Studio signs the user in through its **Presidio AD** auth provider (OAuth 2.0 with OIDC
auto-discovery against the Entra tenant, client ID `14781186-bb8f-4d4a-ade0-243c4512ebe7`,
scopes `openid`, `profile`, `api://14781186-bb8f-4d4a-ade0-243c4512ebe7/ReadUsers`,
`offline_access`) and sends the resulting token as `Authorization: Bearer <token>`.
Because the scope is the app's own API, the token's `aud` is `api://14781186-...` or the bare
client ID. The Worker accepts both (`ENTRA_AUDIENCES`), checks issuer and signature against
the tenant JWKS, and never holds a client secret. Connector header fields (like `X-Test-Value`)
are read per request and never stored or logged.
