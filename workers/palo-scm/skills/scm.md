---
name: palo-scm
description: Manage Palo Alto Strata Cloud Manager candidate config (addresses, services, rules, NAT, zones, folders) through the palo-scm MCP tools.
---

# Palo Alto SCM via palo-scm

All changes land in **candidate config**. There is no commit or push tool; a human pushes in the SCM console.

## Tools
| Tool | Use |
|---|---|
| `scm_list` | `type`, `folder`, optional `name`, `position`. Returns all pages. |
| `scm_get` | `type` + `folder` + `name`, or `type` + `id`. |
| `scm_create` | `type`, `folder`, `payload`, `position` for rules. 409 returns `already_exists: true`. |
| `scm_update` | `type`, `id`, `payload`. `merge` defaults to true: send only changed fields. |
| `scm_delete` | `type`, `id`. Look up the id with `scm_get` first. |
| `scm_api_request` | Anything else under `/config/` (e.g. snippet association). |
| `scm_import_config` | Bulk create. Use `dry_run: true` first. |

## Types
`address`, `address-group`, `service`, `service-group`, `tag`, `security-rule`, `nat-rule`, `zone`, `folder`, `snippet`, `application` (read-only, look up by `name`), `external-dynamic-list`, `url-category`, `application-filter`, `application-group`, `schedule`, `anti-spyware-profile`, `dns-security-profile`, `vulnerability-protection-profile`, `wildfire-anti-virus-profile`, `url-access-profile`, `file-blocking-profile`, `profile-group`.

`folder` and `snippet` types take no folder argument. Zones accept `snippet` instead of `folder`. Rules take `position` `pre` (default) or `post`.

## Payload shapes
- **address**: `{name, ip_netmask: "10.0.0.0/24"}` or `{name, ip_range: "10.0.0.1-10.0.0.9"}` or `{name, fqdn: "a.example.com"}`; optional `description`, `tag: []`.
- **address-group**: `{name, static: ["addr1","addr2"]}` or `{name, dynamic: {filter: "'tag1' and 'tag2'"}}`.
- **service**: `{name, protocol: {tcp: {port: "80,443"}}}` (or `udp`); optional `source_port`.
- **service-group**: `{name, members: ["svc1","svc2"]}`.
- **tag**: `{name, color: "Red", comments}`.
- **zone**: `{name, network: {layer3: []}}` (layer2, virtual_wire, tap, external also valid).
- **security-rule**: `{name, from: ["any"], to: ["any"], source: ["any"], destination: ["any"], application: ["any"], service: ["application-default"], action: "allow"|"deny"|"drop", source_user: ["any"], category: ["any"], log_end: true, profile_setting: {group: ["name"]}, disabled: false}`. Rule order is creation order within the position.
- **nat-rule**: `{name, from: ["z1"], to: ["z2"], source: ["any"], destination: ["any"], service: "any", source_translation: {dynamic_ip_and_port: {interface_address: {interface: "ethernet1/1"}}}, destination_translation: {translated_address: "x", translated_port: 8080}, disabled: false}`.
- **folder**: `{name, parent: "All Firewalls", description}`. **snippet**: `{name, description}`.

Dependencies must exist first: tags, addresses and services, then groups, then rules. Names must match exactly.

## Common tasks
- Disable a rule: `scm_get` the rule, then `scm_update` with `{disabled: true}`.
- Check existence: `scm_list` with `name`.
- Associate a snippet with a folder: `scm_api_request` GET `/config/setup/v1/folders/{id}`, then PUT with `snippets` extended. Skip if already present.

## scm_import_config
Config JSON keys: `address_objects`, `service_objects`, `address_groups`, `service_groups`, `security_rules`, `nat_rules`, each an array of payloads (optional per-item `folder`). Order is objects, then groups, then rules. Use `only` to limit keys and `dry_run` to validate names and folders without creating anything. The result lists created, skipped (409) and failed counts per key, with errors.

## Errors
- 401 is retried once automatically with a fresh token.
- 404 on get means the object is absent in that folder.
- Missing `X-SCM-*` headers are reported as a connector configuration error.
