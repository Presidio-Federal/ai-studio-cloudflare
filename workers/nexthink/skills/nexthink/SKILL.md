---
name: nexthink
description: Query and act on Nexthink Infinity (DEX) through the nexthink MCP tools: run saved NQL API queries, look up devices and users, list and run remote actions and workflows, send campaigns to employees, and write enrichment fields. Use when the user asks about Nexthink, DEX, employee device health, Collector UIDs, remote actions, workflows, campaigns, or NQL.
---

# Nexthink MCP Server

An MCP tool server for the Nexthink Infinity API. Reads go through **saved NQL API queries** (Nexthink cannot run ad-hoc NQL over the API). Writes go through purpose-specific tools that enforce approval in code.

Provenance labels: **[python]** = verified from the source Python server. **[pycache]** = from the stale compiled `nql_catalog` in the source folder, not in the current `.py` files. **[unverified]** = not from the source; treat as a guess until a call succeeds.

## !!!!! APPROVAL RULES: THESE ACT ON REAL PEOPLE AND DEVICES !!!!!

The tools refuse these calls unless `approved=true`. Only set it after the user has confirmed the exact targets in this conversation. Never set it on your own. [python]

| Action | Tool | Guard in code |
|--------|------|---------------|
| Run a **REMEDIATION** remote action | `nexthink_execute_remote_action` | refused without `approved=true`. DATA_COLLECTION actions run without it, but only run them when the user asked for that diagnostic |
| Start a workflow | `nexthink_trigger_workflow` | **always** refused without `approved=true` (workflows can remediate) |
| Send a campaign to employees | `nexthink_trigger_campaign` | **always** refused without `approved=true` (employees see it) |
| Write inventory enrichment | `nexthink_enrich` | **always** refused without `approved=true` |

Hard limits [python]: 100 Collector UIDs per remote action call, 100 devices and 100 users per workflow call, 100 users per campaign, 100 objects per enrichment call. An action with `api_enabled` false cannot be run.

- **Never** loop an action over many devices or users unless the user asked for that set. Show the list and get one confirmation.
- Always `nexthink_describe_remote_action` or `nexthink_describe_workflow` before running, and show the user what it does and which targets it will hit.
- There is no tool to create or delete NQL queries, remote actions, workflows or campaigns, and `nexthink_api_request` is GET only.

## Available Tools

| Tool | Purpose | When to use |
|------|---------|-------------|
| `nexthink_nql_execute` | Run a saved NQL API query by id (max 1,000 rows) | ALL reads: devices, users, health, crashes, results of actions |
| `nexthink_list_remote_actions` | List remote actions (default purpose DATA_COLLECTION) | Find an action id |
| `nexthink_describe_remote_action` | Full inputs/outputs, API eligibility | Before executing |
| `nexthink_execute_remote_action` | Run an action on Collector UIDs | Diagnostics or approved fixes |
| `nexthink_list_workflows` | List workflows by trigger method | Find a workflow id |
| `nexthink_describe_workflow` | Workflow config and required inputs | Before triggering |
| `nexthink_trigger_workflow` | Start a workflow (approval required) | Approved remediation |
| `nexthink_trigger_campaign` | Send a campaign by user SID (approval required) | Employee surveys |
| `nexthink_enrich` | Write inventory fields (approval required) | Pushing external context in |
| `nexthink_api_request` | GET any `/api/...` path | Only when no other tool fits (new in the Worker, not in the Python server) |

Why not generic CRUD: the API is saved-query execution plus action endpoints, not resources. Collapsing these into create/update/delete would bypass the approval guards and the filtering logic (purpose filter, 4-way workflow listing, remote-action eligibility check).

## Standard Workflow

1. **Find the target.** `nexthink_nql_execute` with `#mcp_device_lookup` (gives `device.collector.uid`) or `#mcp_user_lookup` (gives `user.sid`). Pass `"*"` for filters you do not need. See [reference/nql-catalog.md](reference/nql-catalog.md).
2. **Diagnose** with the read queries (health, crashes, top processes, connectivity).
3. **Act (only if asked):** list, describe, show the user the plan, get confirmation, then execute with `approved=true` where required.
4. **Read the result.** Remote action: query `#mcp_remote_action_result` with the returned `request_id`. Workflow: `#mcp_workflow_result`. Campaign: `#mcp_campaign_responses` with each `requests[].requestId`. Results can lag, so retry after a short wait.
5. **Report** what ran, on which targets, and the outcome.

## Decision Tree

Load only the ONE reference the request needs.

- Any read, lookup, health, crashes, software, alerts, DEX score, or "which query do I use" → [reference/nql-catalog.md](reference/nql-catalog.md)
- Remote actions (list, describe, run, read result) → [reference/remote-actions.md](reference/remote-actions.md)
- Workflows or campaigns → [reference/workflows-campaigns.md](reference/workflows-campaigns.md)
- Writing enrichment fields → [reference/enrichment.md](reference/enrichment.md)
- Exact tool parameters → [reference/tool-parameters.md](reference/tool-parameters.md); sample calls → [reference/examples.md](reference/examples.md)

## Credential Resolution

Credentials arrive as request headers set on the AI Studio connector, used for that request only and never stored or logged. There are no tool arguments for credentials. [python: same header names]

| Value | HTTP header | Required |
|-------|-------------|----------|
| Instance URL | `X-NEXTHINK-HOST` | yes |
| Client ID | `X-NEXTHINK-CLIENT-ID` | yes |
| Secret key | `X-NEXTHINK-SECRET-KEY` | yes |

`X-NEXTHINK-HOST` accepts the portal, login or API host: `https://instance.region.nexthink.cloud`, `instance-login.region...` or `instance.api.region...`. Region is one of `us`, `eu`, `pac`, `meta`. The Worker gets an OAuth2 client-credentials token (HTTP Basic, scope `service:integration`) from `https://<instance>-login.<region>.nexthink.cloud/oauth2/default/v1/token`, caches it in memory until 30 s before expiry (default 900 s), and calls `https://<instance>.api.<region>.nexthink.cloud`. [python] The Python server's env-var fallback (`NEXTHINK_HOST` etc.) does not exist in the Worker.

## Response Format

Tools return `{"ok": true/false, ...}`. On failure `error` holds the message (API error text is cut at 2,000 characters) and `status_code` the HTTP status when there was one. Only HTTP 200 counts as success. Guard refusals add `approval_required: true`. Responses over about 200,000 characters are truncated (`truncated: true`); this cap is new in the Worker. [python for envelope]

## Reference

- [reference/nql-catalog.md](reference/nql-catalog.md): saved queries, their parameters and the NQL to create them
- [reference/remote-actions.md](reference/remote-actions.md): list, describe, execute, results
- [reference/workflows-campaigns.md](reference/workflows-campaigns.md): workflows and campaigns
- [reference/enrichment.md](reference/enrichment.md): allowed identification and field names
- [reference/tool-parameters.md](reference/tool-parameters.md): full parameter tables
- [reference/examples.md](reference/examples.md): sample call sequences
