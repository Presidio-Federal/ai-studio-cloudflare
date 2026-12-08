---
name: palo-scm
description: Manage Palo Alto Strata Cloud Manager (SCM) candidate configuration through the palo-scm MCP tools: address objects and groups, services, tags, security rules, NAT rules, zones, folders, snippets, security profiles, and bulk import of a converted firewall config. Use when the user asks about Strata Cloud Manager, SCM, Prisma Access or NGFW policy objects, security or NAT rules, Panorama-to-SCM migration, folders or snippets, or importing a converted Palo Alto config.
---

# Palo Alto SCM MCP Server

An MCP tool server for managing Palo Alto Strata Cloud Manager configuration through the SCM REST API. A small set of generic tools takes a resource `type`; this skill and its references hold the per-resource knowledge.

## !!!!! CANDIDATE CONFIG ONLY: NO PUSH !!!!!

- Every write lands in the **candidate** configuration. **Nothing is pushed or committed.** There is no push tool, and `scm_api_request` refuses push and commit endpoints.
- After changes, tell the user that pushing is a separate step in the SCM console.
- **Merge vs full PUT:** `scm_update` merges only for `security-rule` (reads the current rule, drops `id`, `folder`, `snippet`, `device`, `policy_type`, overlays your payload). Every other type, **including `nat-rule`, is a full PUT**: send the whole object or fields are lost.
- **Duplicates:** `scm_create` reports HTTP 409 as `already_exists: true` (treat as skip). `scm_import_config` counts only 409 as skipped. Any other duplicate error (for example a 400) is a failure, not a skip.
- **Never** bulk-delete or loop deletes without the user asking for each target. Look the id up with `scm_get` first.
- `applications` is read-only and can only be looked up by name.

Provenance labels used in this skill: **[gist]** = taken from the source Python server (`scm_mcp_server.py`). **[not from gist]** = standard SCM API knowledge, not verified against the gist. Treat unlabeled-by-gist payload fields as unverified until a create succeeds.

## Available Tools

| Tool | Purpose | When to use |
|------|---------|-------------|
| `scm_list` | List a type in a folder (all pages), or exact `name` / `names` lookup | ALL reads, existence checks, finding ids |
| `scm_get` | One object by `id`, or by exact `name` in a folder | Before update or delete |
| `scm_create` | Create one object (candidate) | New objects. 409 = already exists |
| `scm_update` | PUT by id. Merge only for `security-rule` | Changing an existing object |
| `scm_delete` | Delete by id | Removal, only when asked |
| `scm_api_request` | Raw call under `/config/` | Snippet association and anything else not covered |
| `scm_import_config` | Bulk create from a converted config JSON | Migration imports. Dry run first |

## Standard Workflow

1. **Choose the folder.** Use the user's folder. If none is given the default is `Migration` (or the connector's `X-SCM-FOLDER`). Folders and snippets take no folder argument.
2. **Read** with `scm_list` (use `name` to check existence). Never list `application`; use `names`.
3. **Create dependencies first:** tags, addresses, services, then groups, then rules. Names must match exactly.
4. **Change:** `scm_create` for new, `scm_update` for existing (see merge rule above).
5. **Verify** with `scm_get` or `scm_list`.
6. **Report** that changes are candidate only and still need a push in SCM.

## Type and Path Convention

Pass a singular `type` (`address`, `security-rule`, ...). The plural endpoint names (`addresses`, `security-rules`) are accepted too. The Worker maps types to a fixed endpoint allowlist under `https://api.strata.paloaltonetworks.com`. [gist]

| Area | Types | Reference |
|------|-------|-----------|
| Objects | `address`, `address-group`, `service`, `service-group` | [reference/addresses-services.md](reference/addresses-services.md) |
| Security rules | `security-rule` | [reference/security-rules.md](reference/security-rules.md) |
| NAT rules | `nat-rule` | [reference/nat-rules.md](reference/nat-rules.md) |
| Zones, tags, folders, snippets | `zone`, `tag`, `folder`, `snippet` | [reference/zones-tags-folders-snippets.md](reference/zones-tags-folders-snippets.md) |
| Profiles and other objects | `application` (read-only), `application-filter`, `application-group`, `external-dynamic-list`, `url-category`, `schedule`, the profile types, `profile-group` | [reference/profiles-and-objects.md](reference/profiles-and-objects.md) |
| Bulk import | `scm_import_config` | [reference/import-config.md](reference/import-config.md) |

## Decision Tree

Load only the ONE reference the request needs, to keep the context window small.

- Create or change addresses, address groups, services, service groups → addresses-services.md
- Anything about allow/deny policy → security-rules.md
- Anything about source/destination NAT → nat-rules.md
- Zones, tags, folders, snippets, or associating a snippet with a folder → zones-tags-folders-snippets.md
- Security profiles, URL categories, EDLs, schedules, application lookup → profiles-and-objects.md
- "Import this converted config" → import-config.md
- Need exact tool parameters → tool-parameters.md; need sample calls → examples.md

## Credential Resolution

Credentials arrive as request headers set on the AI Studio connector. They are used for that request only and are never stored or logged. There are no tool arguments for credentials.

| Value | HTTP header | Required |
|-------|-------------|----------|
| TSG ID | `X-SCM-TSG-ID` | yes |
| Client ID | `X-SCM-CLIENT-ID` | yes |
| Client secret | `X-SCM-CLIENT-SECRET` | yes |
| Default folder | `X-SCM-FOLDER` | no (default `Migration`) |

The Worker exchanges them for an OAuth2 token (`scope=tsg_id:<id>`), caches it in memory until 120 s before expiry, and retries once on 401. [gist] If it still fails, ask the user to check the TSG ID, client ID and secret.

## Response Format

Tools return JSON text: `{"ok": true, "status_code", "data"}` on success and `{"ok": false, "status_code", "error", "data"}` on failure. `scm_create` adds `already_exists: true` on 409. `scm_list` adds `count`. Missing credential headers are reported as a connector configuration error.

## Reference

- [reference/tool-parameters.md](reference/tool-parameters.md): full parameter tables for every tool
- [reference/examples.md](reference/examples.md): practical calls
- [reference/addresses-services.md](reference/addresses-services.md): address, address-group, service, service-group
- [reference/security-rules.md](reference/security-rules.md): security rules, position, merge update
- [reference/nat-rules.md](reference/nat-rules.md): NAT rules, full-PUT update, enable/disable
- [reference/zones-tags-folders-snippets.md](reference/zones-tags-folders-snippets.md): zones, tags, folders, snippets, snippet association
- [reference/profiles-and-objects.md](reference/profiles-and-objects.md): profiles, EDLs, URL categories, schedules, applications
- [reference/import-config.md](reference/import-config.md): bulk import semantics and result format
