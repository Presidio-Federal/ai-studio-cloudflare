---
name: jamf
description: Manage Jamf Pro through the jamf MCP tools: find and inspect computers and mobile devices, device health and history, MDM commands, static computer groups, ADE PreStage serial scope, and Jamf Pro user accounts. Use when the user asks about Jamf, a Mac or iPad or iPhone in Jamf, serial number lookups, inventory, MDM commands, check-in, computer groups, PreStage or ADE enrollment, or Jamf admin accounts.
---

# Jamf MCP Server

An MCP tool server for Jamf Pro. A small set of generic REST tools takes a `path`; this skill and its references teach the paths, filters and payloads that the former Python tools (find device, dossier, health, MDM commands, groups, PreStages, accounts) used.

## !!!!! SAFETY !!!!!

- **Destructive MDM commands are forbidden.** Never send `ERASE_DEVICE`, `ENABLE_LOST_MODE`, `DISABLE_LOST_MODE`, `PLAY_LOST_MODE_SOUND`, `DEVICE_LOCK`, `CLEAR_PASSCODE`, `DELETE_USER`, `SET_RECOVERY_LOCK`, `SHUT_DOWN_DEVICE`, `SET_AUTO_ADMIN_PASSWORD`, `ENABLE_REMOTE_DESKTOP` or `DISABLE_REMOTE_DESKTOP`. **The Worker does not enforce this list; you must.** Only the allowlist in [reference/mdm-commands.md](reference/mdm-commands.md) may be sent.
- **Ask the user to confirm first** before: restarting a device, logging out a user, changing static group membership, changing PreStage scope, creating or deleting accounts. The old Python tools required `confirm=true`.
- **Static groups only.** Never change membership of a smart group.
- **Read before write.** Use `jamf_get` / `jamf_list` to confirm the exact device, group or account id before any POST, PUT or DELETE.
- **Never log or echo** account passwords (`plainPassword`) or credentials.
- Prefer lean reads (default sections, `page-size` 25) over `ALL` sections; `APPLICATIONS` and `EBOOKS` are bulky.

Provenance label: **[python]** = taken from the source Python tools in `jamf-mcp/tools`. Statements without it are Worker-specific.

## Available Tools

| Tool | Purpose | When to use |
|------|---------|-------------|
| `jamf_list` | GET a collection path with `query` | Searches, lists, filtered inventory |
| `jamf_get` | GET one resource path | One device, group, account |
| `jamf_create` | POST | Create account, queue MDM command |
| `jamf_update` | PUT | Replace/update (accounts, PreStage scope, Classic group membership XML) |
| `jamf_delete` | DELETE | Remove an account only when asked |
| `jamf_api_request` | Any method | PATCH and anything else |

All take `path` (starts with `/`, never a full URL), optional `query` (string-to-string map) and `body`. `api` is `pro` (default, `/api`) or `classic` (`/JSSResource`; XML bodies are raw strings).

## Standard Workflow

1. **Resolve the device.** Search by serial, username, email or name with an RSQL filter ([reference/computers.md](reference/computers.md) or [reference/mobile-devices.md](reference/mobile-devices.md)). Never guess ids.
2. **Read** only the sections you need.
3. **Diagnose** with health and history if the user is troubleshooting.
4. **Act** (MDM command, group change, PreStage change) only after confirmation.
5. **Verify** by reading again (command status, group membership, scope).

## Known Worker Limitation: repeated `section` parameter

Jamf inventory endpoints take `section` as a **repeated** query parameter. `query` is a plain map, so only one `section` value can be sent per call. Workarounds: one section per call, or use `/v1/computers-inventory-detail/{id}` (all sections) for a computer, or `/v2/mobile-devices/{id}/detail` for a mobile device. This is a Worker gap and should be fixed in code.

## Decision Tree

Load only the ONE reference the request needs, to keep the context window small.

- Find or inspect a Mac, device health, history/timeline → [reference/computers.md](reference/computers.md)
- Find or inspect an iPhone/iPad → [reference/mobile-devices.md](reference/mobile-devices.md)
- Send or list MDM commands (inventory update, blank push, restart, ...) → [reference/mdm-commands.md](reference/mdm-commands.md)
- Static computer groups → [reference/computer-groups.md](reference/computer-groups.md)
- ADE PreStage list or serial assignment, waiting for enrollment → [reference/prestages.md](reference/prestages.md)
- Jamf Pro admin accounts → [reference/accounts.md](reference/accounts.md)
- Exact parameters or sample calls → tool-parameters.md, examples.md

## Credential Resolution

Credentials are connector header fields set in AI Studio, read per request, exchanged for a short-lived Jamf OAuth token (cached in memory only) and never stored or logged. There are no tool arguments for credentials.

| Value | HTTP header |
|-------|-------------|
| Pro API root, e.g. `https://acme.jamfcloud.com/api` | `X-JAMF-URL` |
| API client ID | `X-JAMF-CLIENT-ID` |
| API client secret | `X-JAMF-CLIENT-SECRET` |

Classic calls (`api: classic`) use `<origin>/JSSResource` with the same token. Privilege errors (403) usually mean the API role lacks the named privilege; say which one. [python]

## Response Format

Tools return JSON text: `{"ok", "status_code", "path", "data"}`; failures add `error`. Large bodies are truncated with `truncated: true`; narrow the query.

## Reference

- [reference/tool-parameters.md](reference/tool-parameters.md): parameter tables
- [reference/examples.md](reference/examples.md): practical calls
- [reference/computers.md](reference/computers.md): computer search, inventory sections, dossier, health, history
- [reference/mobile-devices.md](reference/mobile-devices.md): mobile search, sections, dossier, history
- [reference/mdm-commands.md](reference/mdm-commands.md): allowlisted commands, queueing, status
- [reference/computer-groups.md](reference/computer-groups.md): list groups, add/remove a computer on a static group
- [reference/prestages.md](reference/prestages.md): PreStage list, scope, serial assign/unassign, enrollment wait
- [reference/accounts.md](reference/accounts.md): account CRUD
