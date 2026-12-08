# SCM Address and Service Objects

Types: `address`, `address-group`, `service`, `service-group`. Endpoints (all under `/config/objects/v1`): `addresses`, `address-groups`, `services`, `service-groups`. [gist]

Payload field shapes below are **[not from gist]** unless noted: standard SCM API knowledge, verified only by a successful create. The gist sends payloads unchanged, so these shapes pass through as given.

## Rules
- Create order: tags first (if referenced), addresses and services, then groups, then rules. Names must match exactly. [gist]
- Address: name plus **exactly one** of `ip_netmask`, `fqdn`, `ip_range`. [gist]
- 409 on create = already exists (skip). [gist]
- Updates are a **full PUT**: send the whole object. `scm_get` first, change fields, send everything.

## address
```
{ "name": "web-01", "ip_netmask": "10.0.0.5/32", "description": "...", "tag": ["prod"] }
{ "name": "range-a", "ip_range": "10.0.0.1-10.0.0.9" }
{ "name": "site", "fqdn": "a.example.com" }
```
Optional: `description`, `tag` (list of existing tag names).

## address-group
```
{ "name": "web-servers", "static": ["web-01", "web-02"] }
{ "name": "tagged", "dynamic": { "filter": "'prod' and 'web'" } }
```

## service
```
{ "name": "tcp-8443", "protocol": { "tcp": { "port": "8443" } } }
{ "name": "udp-dns", "protocol": { "udp": { "port": "53" } } }
```
Ports may be a list like `"80,443"` or a range `"8000-8100"`. Optional `source_port`.

## service-group
```
{ "name": "web-svcs", "members": ["tcp-80", "tcp-443"] }
```

## Workflow
1. `scm_list(type="address", folder=F, name="web-01")` to check existence.
2. `scm_create(type="address", folder=F, payload={...})`.
3. `scm_get` to verify. Remind the user it is candidate config.
