# Tool parameters

- `path` (required): starts with `/`, relative to `/api/v0`.
- `query`: object of strings.
- `body` (create, update, api_request): JSON object, or a raw string (topology YAML for `/import`).
- `method` (api_request only): GET, POST, PUT, PATCH, DELETE.

Results are `{ok, status_code, path, data|error}`. Large responses are truncated; ask for a narrower resource.

Only allowlisted endpoints work. User, group, system and licensing APIs are refused.
