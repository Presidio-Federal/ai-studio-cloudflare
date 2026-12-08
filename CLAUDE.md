# CLAUDE.md

Rules for building and deploying MCP Workers in this repo. Each Worker is an AI Studio connector (migrated from the EKS MCP containers).

## Layout

```
packages/shared/          auth (jose JWKS), http helpers, registerCrudTools, credentialHeader
workers/<name>/
  wrangler.jsonc          name = folder name, Entra vars
  package.json            dev / build (wrangler deploy --dry-run --outdir dist) / typecheck
  tsconfig.json
  src/index.ts            fetch handler: /mcp only, authenticate(), createMcpHandler
  skills/<name>/SKILL.md  + reference/*.md  (same structure as the cisco-iosxe-mcp skill)
  README.md
```

- npm workspaces at the root (`packages/*`, `workers/*`). Run `npm install` at the root.
- Every Worker must build and typecheck on its own from its folder: `cd workers/<name> && npm run typecheck && npm run build`.
- Copy `workers/test-echo` (smallest) or `workers/palo-scm` (full example) when adding a Worker. Do not add a root-level wrangler config.

## Auth (do not deviate)

- AI Studio signs the user in with the Entra app **Presidio AD** (OAuth) and sends `Authorization: Bearer <token>`.
- The Worker only validates: `authenticate(request, env)` from `@ai-studio/shared` (jose `createRemoteJWKSet`). It never holds a client secret and never does OAuth itself.
- Missing or invalid token returns 401 with `WWW-Authenticate`. Anything other than `/mcp` returns 404.
- ALL Workers share the same Entra app, so copy the same four `vars` (`ENTRA_JWKS_URL`, `ENTRA_ISSUER`, `ENTRA_TENANT_ID`, `ENTRA_AUDIENCES`) into each `wrangler.jsonc`. Do not invent a per-Worker audience. (The palo-scm README says to set its own; that note is outdated.)
- Cloudflare Access stays OFF.
- Vendor credentials arrive as request headers from the AI Studio connector (`X-<VENDOR>-*`). Read them per request with `credentialHeader`, never store, cache beyond the request's token exchange, or log them. Read lazily so `tools/list` works without them.

## Tool design

- Few generic tools, per-vendor prefix: `list`, `get`, `create`, `update`, `delete`, plus an `api_request` escape hatch (see `registerCrudTools`, palo-scm `scm_*`). Per-resource knowledge goes in `skills/`, not in many tools.
- Match the source Python server or gist exactly. Never invent behavior. Tag skill facts as verified (from source) or **[not from gist]** / unverified.
- Destructive actions need guards: candidate-only writes where the vendor has them (palo-scm has no push tool and blocks push endpoints), no bulk or looped deletes unless the user asks per target, dry run first for bulk imports, `validatePath` on raw API paths and an endpoint allowlist.
- Cap response sizes (`readCapped`) and paginate (`paginate`).

## Skills

Each Worker ships `skills/<name>/SKILL.md` (frontmatter name and description, tool table, standard workflow, safety rules) with `reference/` files per resource area and a `tool-parameters.md`. Skills are loaded into AI Studio separately from the Worker deploy.

## Cloudflare Workers Builds (per Worker)

- Project name must equal the `name` in `wrangler.jsonc`.
- Path = `/workers/<name>` (the folder, not a file).
- Production branch = `main`. A wrong branch causes "root directory not found".
- Build command: blank. Deploy command: `npx wrangler deploy`.
- Access off.
- Build watch paths: include `workers/<name>/*` and `packages/shared/*`, so only affected Workers rebuild on pushes to main and on PRs.
- Preview builds: turn OFF in the project settings. On PR branches Cloudflare runs `npx wrangler preview`, which fails with "Your Wrangler configuration is missing a `previews` block". If previews are ever wanted, add a `previews` block with the four `ENTRA_*` vars to `wrangler.jsonc` instead.
- URL: `https://<name>.nfr-us-presidio.workers.dev/mcp`. Custom domain `presidio.tech` is planned, not set up.
- The preview/PR check stays red until the Worker exists; this is expected for a new Worker's first PR.

## Checklist: adding a new Worker

1. Read the source Python or gist (gist hosts are blocked in the sandbox; ask the user to paste it).
2. Tell the user the plan and the file list BEFORE committing.
3. Copy the template Worker, rename `name`, README, server name.
4. Set the four Entra vars exactly as in the other Workers.
5. Implement tools via shared helpers; read vendor headers per request.
6. Write `skills/<name>/` (SKILL.md + reference/), tagging unverified items.
7. Run `npm install`, then typecheck and build from the Worker folder.
8. Open one PR for the Worker. Do NOT deploy.
9. After the user approves and merges: create the Workers Builds project (settings above, including watch paths and Preview builds off), then add the AI Studio connector (URL `/mcp`, sign-in Presidio AD, vendor header fields).
10. Verify against the live vendor; until then state it is unverified.

## Process rules

- Never deploy or change Cloudflare settings without the user's approval.
- One PR per Worker. Docs-only changes (like this file) go in separate PRs.
- Branch from `main`; PR body uses the attribution lines from the session instructions.
- Keep answers short and verify sources before claiming; the user is unhappy when behavior is invented.
