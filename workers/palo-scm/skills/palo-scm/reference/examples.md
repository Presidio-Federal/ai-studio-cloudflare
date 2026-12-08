# SCM MCP: Examples

All writes are candidate config only.

## Check, then create an address
```
scm_list(type="address", folder="Migration", name="web-01")
scm_create(type="address", folder="Migration", payload={"name": "web-01", "ip_netmask": "10.0.0.5/32"})
→ {"ok": true, "status_code": 201, ...}    (409 → {"ok": true, "already_exists": true})
```

## Create a tag, then a group that uses addresses
```
scm_create(type="tag", folder="Migration", payload={"name": "prod", "color": "Red"})
scm_create(type="address-group", folder="Migration", payload={"name": "web-servers", "static": ["web-01", "web-02"]})
```

## Create a security rule (pre rulebase) and disable it later
```
scm_create(type="security-rule", folder="Migration", position="pre", payload={...})
scm_get(type="security-rule", folder="Migration", position="pre", name="allow-web")   → id
scm_update(type="security-rule", id="<id>", payload={"disabled": true})                (merge)
```

## Disable a NAT rule (full PUT)
```
scm_get(type="nat-rule", folder="Migration", position="pre", name="snat-out")   → full rule + id
scm_update(type="nat-rule", id="<id>", payload=<full rule with "disabled": true>)
```

## Look up applications (name only)
```
scm_list(type="application", names=["ssl", "web-browsing"])
```

## Folder, snippet, association
```
scm_create(type="folder", payload={"name": "DG-East", "parent": "All Firewalls"})
scm_create(type="snippet", payload={"name": "baseline"})
scm_list(type="folder")      → find DG-East, check its snippets
scm_api_request(method="PUT", path="/config/setup/v1/folders/<id>", body={"name": "DG-East", "parent": "All Firewalls", "snippets": ["baseline"]})
```

## Import a converted config
```
scm_import_config(config={...}, folder="DG-East", dry_run=true)
scm_import_config(config={...}, folder="DG-East", only="address_objects,service_objects")
```
