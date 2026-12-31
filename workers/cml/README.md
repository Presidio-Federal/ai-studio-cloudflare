# cml Worker

MCP Worker for Cisco Modeling Labs. Generic `cml_*` tools call the CML REST API (`/api/v0`); workflows live in `skills/cml/`.
Endpoints follow Cisco's `virl2_client`; the header names match `Presidio-Federal/cml-mcp`. **Not yet verified against a live CML.**

## Request headers
| Header | Purpose |
|---|---|
| `Authorization: Bearer <Entra token>` | Presidio SSO, checked by the Worker |
| `X-CML-Username`, `X-CML-Password` | The user's own CML login |
| `X-CML-Token` | A CML token, instead of the two above |

CML credentials are passed to CML and never stored or logged.

## Setup
1. Cloudflare Tunnel: publish CML on a hostname. For a self-signed CML certificate set `noTLSVerify` on that tunnel route.
2. Protect that hostname with an Access application whose only policy is **Service Auth** for one service token.
3. `wrangler.jsonc`: set `CML_URL` to that hostname.
4. Worker secrets: `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET`.
5. Workers Builds: project `cml`, path `/workers/cml`, branch `main`, deploy command `npx wrangler deploy`.

Unlike the AI Studio server, users cannot choose the CML host. This keeps the service token from being sent anywhere else.
