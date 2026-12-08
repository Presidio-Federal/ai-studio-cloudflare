# SCM Bulk Import (`scm_import_config`)

Creates objects, groups and rules from a converted firewall config JSON. Candidate config only. [gist]

## Input
`config` is the **parsed JSON object** (not a file path). Keys, processed in this fixed order regardless of the order in `only`: [gist]

1. `address_objects`
2. `address_groups`
3. `service_objects`
4. `service_groups`
5. `security_rules`
6. `nat_rules`

Each key is an array of payloads. A missing key is treated as empty. Items run in file order and are sent **unchanged**. [gist]

## Parameters
| Param | Default | Notes |
|-------|---------|-------|
| `config` | required | Parsed JSON object |
| `folder` | `Migration` (or `X-SCM-FOLDER`) | Every object goes here. Per-item `folder` is **not** read. [gist] |
| `only` | `""` | Comma-separated subset of the keys. Empty = all. Unknown names are ignored. [gist] |
| `position` | `pre` | Applies to security and NAT rules |
| `dry_run` | false | No API writes; only checks that each item has a `name` |

## Counting
- 200 or 201 = created. **409 = skipped.** Anything else, or an exception = failed. A 400 duplicate is a **failure**. [gist]
- Dry run: an item with a `name` counts as created; otherwise the error is `Missing name: {item}`. [gist]
- Live mode sends every item, including ones with no name. [gist]

## Result
```
{ "dry_run": false, "scope": [...keys...], "results": {
    "address_objects": { "created": 10, "skipped": 2, "failed": 1, "errors": ["name: 400 {...}"] },
    "nat_rules": "skipped"
} }
```
- Counts cover all items. `errors` is capped at the first **10 per type**. [gist]
- Types not in scope are the string `"skipped"`. [gist]
- Error strings are `{name}: {status} {body}` for non-2xx and `{name}: {exception}` for exceptions. [gist; exact format to spot-check against the raw file]

## Worker limits (differences from the Python server)
- A live import of more than 900 items is refused (Cloudflare allows about 1000 upstream calls per request). Split it with `only`.
- The Python server slept 0.5 s between calls; the Worker does not.

## Workflow
1. Make sure the target folder exists (`scm_list(type="folder")`; create it if not).
2. **Dry run first:** `scm_import_config(config=..., dry_run=true)`. Fix missing names.
3. Import objects first (`only="address_objects,service_objects"`), then groups, then rules, or all at once if under 900 items.
4. Report created, skipped and failed per type with the errors.
5. Remind the user it is candidate config and needs a push in SCM.
