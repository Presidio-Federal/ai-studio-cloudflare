# Enrichment

`nexthink_enrich` writes external context into Nexthink inventory fields (`POST /api/v1/enrichment/data/fields`). It changes inventory data and **requires `approved=true`**. [python]

## Shape

```
domain: "servicenow"            # short source label, required
enrichments: [
  { "identification": [ {"name": "user/user/sid", "value": "S-1-5-..."} ],
    "fields": [ {"name": "user/user/ad/department", "value": "Finance"} ] }
]
```

## Enforced in code [python]

- 1 to 100 objects per call.
- `identification` is a list with exactly one `{name, value}`. Allowed names: `device/device/name`, `device/device/uid`, `user/user/sid`, `user/user/uid`, `user/user/upn`, `binary/binary/uid`, `package/package/uid`. Value must be non-empty.
- `fields` needs at least one entry. Each has a `name` and a `value` key. An empty string clears the field.
- Allowed field names: exactly `device/device/configuration_tag`, or starting with `device/device/virtualization/`, `device/device/#`, `user/user/ad/`, `user/user/#`, `user/user/organization/#`, `binary/binary/#`, `package/package/#`. Custom fields use `object/object/#nql_id`.
- Validation runs before the approval check. Without approval the tool returns `approval_required` and the object count.

## Safety

- Show the user every object and value before approving. An empty-string value deletes data.
- Never bulk-clear fields unless the user asked for exactly that.
- Result: `status` and `errors` from the API response.

## Unverified

Whether a given built-in field is writable on the tenant is not in the source. The API reports it in `errors`.
