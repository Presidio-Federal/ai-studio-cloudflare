# SCM MCP: Tool Parameters

`type` is one of: address, address-group, service, service-group, tag, security-rule, nat-rule, zone, folder, snippet, application, external-dynamic-list, url-category, application-filter, application-group, schedule, anti-spyware-profile, dns-security-profile, vulnerability-protection-profile, wildfire-anti-virus-profile, url-access-profile, file-blocking-profile, profile-group. Plural endpoint names also work.

Credentials are never tool arguments; they come from the `X-SCM-*` headers.

## scm_list
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `type` | str | **required** | Resource type |
| `folder` | str | `Migration` | Not used for folder/snippet |
| `snippet` | str | None | Zones only, instead of folder |
| `position` | `pre`/`post` | `pre` | Rules only |
| `name` | str | None | Exact name lookup |
| `names` | list[str] | None | Exact lookups; **required for `application`** |

Pages automatically (limit 500, offset, dedupe by id; applications use 100). A 404 on a name lookup returns an empty list.

## scm_get
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `type` | str | **required** | |
| `id` | str | None | Exactly one of `id` or `name` |
| `name` | str | None | Needs `folder` scope |
| `folder`, `snippet`, `position` | | | As above |

## scm_create
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `type` | str | **required** | `application` is refused |
| `folder` / `snippet` / `position` | | | As above |
| `payload` | dict | **required** | Sent unchanged (zones get `layer3: []` if `network` is missing) |

409 returns `ok: true, already_exists: true`.

## scm_update
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `type` | str | **required** | |
| `id` | str | **required** | |
| `payload` | dict | **required** | Full object, except for security-rule merge |
| `merge` | bool | true | **security-rule only**; all other types are a full PUT |

## scm_delete
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `type` | str | **required** | |
| `id` | str | **required** | Look it up with `scm_get` first |

## scm_api_request
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `method` | GET/POST/PUT/PATCH/DELETE | **required** | |
| `path` | str | **required** | Must start with `/config/`; push and commit endpoints are refused |
| `query` | dict[str,str] | None | |
| `body` | any | None | JSON |

## scm_import_config
See [import-config.md](import-config.md).
