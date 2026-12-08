---
name: palo-scm
description: Manage Palo Alto Strata Cloud Manager config (addresses, services, tags, zones, rules, profiles, folders, snippets) through the palo-scm MCP tools. Candidate config only.
---
# Palo Alto SCM

## Safety
- Every write goes to the CANDIDATE config. Nothing is pushed. Tell the user a push is a separate step in SCM.
- Duplicates are not failures: HTTP 409 or "already exists" means skip.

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
- Updating a security rule (`scm_update`, merge defaults to true): the Worker reads the current rule, drops id, folder, snippet, device and policy_type, applies the changes on top, then PUTs. With `merge: false` it is a plain PUT that replaces the rule.
- NAT rule updates are a full PUT, no merge. Include "disabled" in the payload. To find a NAT rule id, get it by name first (`scm_get`). The same full-PUT rule applies to every type except security-rule.
- Zones: if network is missing on create, the Worker sends {"layer3": []}. A zone can go in a snippet instead of a folder (`snippet` argument).
- Tags: name max 127 chars. color is one of Red, Blue, Green, Orange, Purple, Gray, Yellow. comments optional.
- Address: name plus exactly one of ip_netmask, fqdn, ip_range.
- Create order: tags, addresses, services, then groups, then rules. Names must match exactly.
- Deletes (NAT rules etc.) fail if something still uses the object.

## Folders and snippets
- List: `scm_list` type `folder` (returns name, parent, id, display_name, snippets) or `snippet` (name, id, description, type). No folder argument.
- Create folder: `scm_create` type `folder`, payload {name, parent}. Add `description` only if non-empty. For Panorama migrations the name is the device group and the top parent is "All Firewalls".
- Create snippet: `scm_create` type `snippet`, payload {name, description}. Add `description` only if non-empty. A duplicate returns 409 "Name Not Unique" (skip). A duplicate zone in a snippet returns 400 OBJECT_ALREADY_EXISTS.
- Associate a snippet with a folder (adds it to the folder's snippet list), using `scm_list` and `scm_api_request`:
  1. `scm_list` type `folder`; find the folder by name. If the snippet name is already in its `snippets`, stop (already associated, treat as skip).
  2. `scm_api_request` PUT `/config/setup/v1/folders/{folder id}` with body {name, parent, description, labels (only keys that are set), snippets: current snippets + [snippet]}.

## Importing a converted config
scm_import_config(config, only, position, dry_run). config JSON keys, in this order:
address_objects, address_groups, service_objects, service_groups, security_rules, nat_rules.
- config is the parsed JSON object. Each key is an array of payloads sent unchanged. The folder is the `folder` argument (default "Migration"), not a field of the items.
- only: comma-separated subset of those keys. Unknown names are ignored. Types not in scope are reported as "skipped".
- Run dry_run first. A dry run makes no API writes and only checks that each item has a name ("Missing name: ..." otherwise).
- 200 or 201 = created, 409 = skipped, anything else = failed (including a 400 duplicate).
- Result: {dry_run, scope, results} with created, skipped, failed counts per type and the first 10 errors.
- Cloudflare limits a request to about 1000 upstream calls. The Worker refuses a live import above 900 items; split with `only`.

## Errors
- 401: the Worker refreshes the token and retries once. If it still fails, ask the user to check TSG ID, client ID and secret.
- Responses are {ok, status_code, data}; failures also carry `error`.
- A 400 for a name that is already used is a skip when creating single objects by hand.
