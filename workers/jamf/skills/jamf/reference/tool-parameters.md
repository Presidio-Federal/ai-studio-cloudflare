# Jamf MCP: Tool Parameters

Common: `path` (**required**, starts with `/`, no full URL), `api` (`pro` default or `classic`). Credentials are never tool arguments; they come from the `X-JAMF-*` headers.

## jamf_list / jamf_get
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `path` | str | **required** | e.g. `/v1/computers-inventory` |
| `query` | dict[str,str] | None | Single value per key (no repeated `section`) |
| `api` | `pro`/`classic` | `pro` | |

## jamf_create (POST) / jamf_update (PUT)
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `path` | str | **required** | |
| `body` | object or string | None | JSON object, or a raw string (Classic XML) sent as-is |
| `api` | | `pro` | |

## jamf_delete
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `path` | str | **required** | Confirm the id first |
| `api` | | `pro` | |

## jamf_api_request
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `method` | GET/POST/PUT/PATCH/DELETE | **required** | |
| `path`, `query`, `body`, `api` | | | As above |

Requests retry on 429, 502, 503 and 504 for GET, PUT and DELETE. Responses are capped at about 100 KB.
