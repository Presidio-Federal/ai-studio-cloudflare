---
name: palo-scm
description: Manage Palo Alto Strata Cloud Manager config (addresses, services, tags, zones, rules, profiles, folders, snippets) through the palo-scm MCP tools. Candidate config only.
---
# Palo Alto SCM

## Safety
- Every write goes to the CANDIDATE config. Nothing is pushed. Tell the user a push is a separate step in SCM.
- A duplicate create can return an "already exists" error. `scm_create` reports HTTP 409 as `already_exists: true`; `scm_import_config` counts only 409 as skipped. Other duplicate errors (for example a 400) are reported as failures.

## Tools
scm_list, scm_get, scm_create, scm_update, scm_delete, scm_api_request, scm_import_config.
Each takes a resource type and a folder. Default folder if the user gives none: "Migration" (the connector can override it with the optional `X-SCM-FOLDER` header).
Type names are singular (`address`, `security-rule`, `external-dynamic-list`, ...). The plural endpoint names below (`addresses`, `security-rules`, ...) are accepted too.

## Resource types and API paths (base https://api.strata.paloaltonetworks.com)
/config/objects/v1: addresses, address-groups, services, service-groups, tags,
  external-dynamic-lists, applications, application-filters, application-groups, schedules
/config/security/v1: security-rules, url-categories, anti-spyware-profiles,
  dns-security-profiles, vulnerability-protection-profiles, wildfire-anti-virus-profiles,
  url-access-profiles, file-blocking-profiles, profile-groups
/config/network/v1: nat-rules, zones
/config/setup/v1: folders, snippets

## Rules of use
- applications cannot be listed in full (huge). Always look them up by name (`scm_list` with `names`, or `scm_get` with `name`). The type is read-only.
- Lists page automatically (limit 500) and dedupe by id. Applications use page size 100 and a 120 s timeout.
- Security and NAT rules take position "pre" or "post" (default "pre").
- Updating a security rule (`scm_update`, merge defaults to true): the Worker reads the current rule, drops id, folder, snippet, device and policy_type, applies the changes on top, then PUTs. If the read of the current rule is not HTTP 200, that status is returned with step "read current rule" and nothing is sent. With `merge: false` it is a plain PUT that replaces the rule.
- NAT rule updates are a full PUT of the payload as given, no merge (the source docstring calls it a patch, but the code is a PUT). Send the full rule including "disabled". Use it to enable or disable a rule. To find a NAT rule id, get it by name first (`scm_get`). The same full-PUT rule applies to every type except security-rule.
- Zones: if network is missing on create, the Worker sends {"layer3": []}. A zone can go in a snippet instead of a folder (`snippet` argument).
- Tags: name max 127 chars. `color` and `comments` are optional. Colors seen in the source docstring are e.g. Red, Blue, Green, Orange, Purple, Gray, Yellow; this is an example list, not enforced by the Worker. The payload is sent unchanged. Tags must exist before a rule references them.
- Address: name plus exactly one of ip_netmask, fqdn, ip_range.
- Create order: tags, addresses, services, then groups, then rules. Names must match exactly.
- Deletes (NAT rules etc.) fail if something still uses the object.

## Folders and snippets
- List: `scm_list` type `folder` (returns name, parent, id, display_name, snippets) or `snippet` (name, id, description, type). No folder argument.
- Create folder: `scm_create` type `folder`, payload {name, parent}. Add `description` only if non-empty. For Panorama migrations the name is the device group and the top parent is "All Firewalls".
- Create snippet: `scm_create` type `snippet`, payload {name, description}. Add `description` only if non-empty. Lab notes in the source (dated 2026-11-21, not code behavior): a duplicate snippet returned 409 "Name Not Unique", and a duplicate zone created with `snippet` returned 400 OBJECT_ALREADY_EXISTS. A duplicate folder or snippet returns an "already exists" error.
- Associate a snippet with a folder (adds it to the folder's snippet list), using `scm_list` and `scm_api_request`:
  1. `scm_list` type `folder`; find the folder by name. If the snippet name is already in its `snippets`, stop: report "snippet {snippet} already exists in the associations of {folder}" (the source returns this as a local 409 without calling SCM). If the folder is not found, report 404 "folder {folder} not found".
  2. `scm_api_request` PUT `/config/setup/v1/folders/{folder id}` with body {name, parent, description, labels (only keys that are set), snippets: current snippets + [snippet]}.

## Importing a converted config
scm_import_config(config, only, position, dry_run). config JSON keys, in this order:
address_objects, address_groups, service_objects, service_groups, security_rules, nat_rules.
- config is the parsed JSON object. Each key is an array of payloads sent unchanged. The folder is the `folder` argument (default "Migration"), not a field of the items.
- only: comma-separated subset of those keys. Unknown names are ignored. Types not in scope are reported as "skipped".
- Run dry_run first. A dry run makes no API writes and only checks that each item has a name ("Missing name: ..." otherwise).
- 200 or 201 = created, 409 = skipped, anything else = failed (including a 400 duplicate).
- Types always run in the fixed order above, whatever the order in `only`.
- Live mode sends every item, including ones with no name; only a dry run checks names.
- Result: {dry_run, scope, results} with created, skipped, failed counts per type and, per type, the first 10 errors (counts are never capped).
- Cloudflare limits a request to about 1000 upstream calls. The Worker refuses a live import above 900 items; split with `only`.

## Errors
- 401: the Worker refreshes the token and retries once. If it still fails, ask the user to check TSG ID, client ID and secret.
- Responses are {ok, status_code, data}; failures also carry `error`.
