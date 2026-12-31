# cml Worker

MCP Worker for Cisco Modeling Labs. Generic `cml_*` tools call the CML REST API (`/api/v0`); workflows live in `skills/cml/`.
Endpoints follow Cisco's `virl2_client`; the header names match `Presidio-Federal/cml-mcp`. **Not yet verified against a live CML.**

## Request headers
| Header | Purpose |
|---|---|
| `Authorization: Bearer <token>` | Issued by Cloudflare Access to the client at sign-in |
| `X-CML-Username`, `X-CML-Password` | The user's own CML login |
| `X-CML-Token` | A CML token, instead of the two above |

CML credentials are passed to CML and never stored or logged.

## Sign-in
Unlike the other Workers, this one is behind **Cloudflare Access** with an emailed one-time code, so no Entra change is needed. The Worker verifies the `Cf-Access-Jwt-Assertion` header and serves nothing without it.

1. Zero Trust: add the **One-time PIN** login method.
2. Add a self-hosted Access application for this Worker's `/mcp` hostname. Policy: Allow, emails ending in `@presidio.com`.
3. On the application, under Advanced settings, turn on **Managed OAuth**:
   - allow localhost and loopback clients (Claude Code, Codex),
   - add redirect URI `https://claude.ai/api/mcp/auth_callback` for claude.ai,
   - set **Grant session duration** (how long before users need a new code).
4. `wrangler.jsonc`: set `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`.

Not yet tested. There are [reports](https://github.com/anthropics/claude-ai-mcp/issues/410) of claude.ai web connectors failing against Managed OAuth while Claude Code works.

## CML and deploy
1. Cloudflare Tunnel: publish CML on a hostname. For a self-signed CML certificate set `noTLSVerify` on that tunnel route.
2. Optional, only if nobody uses CML's web page on that hostname (the web page calls the same API): protect it with an Access application whose only policy is **Service Auth** for one service token.
3. Worker secret `CML_URL`: that hostname, with `https://`. It is a secret only to keep it out of this public repo.
4. Only with step 2: Worker secrets `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET`.
5. Workers Builds: project `cml`, path `/workers/cml`, branch `main`, deploy command `npx wrangler deploy`.

Unlike the AI Studio server, users cannot choose the CML host. This keeps credentials and any service token from being sent anywhere else.
