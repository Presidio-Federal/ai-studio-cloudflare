# Saved NQL API queries

`nexthink_nql_execute` only runs queries already saved in **Administration > Content Management > NQL API queries**. There is no API to create or list them. [python/pycache]

Rules [pycache]:
- `query_id` is `#` plus 2 to 255 lowercase letters, digits or underscores. Ids are immutable after creation. [python: regex]
- Parameters start with a single `$`, are unique, and are legal **only in the `where` clause**. The table and time window (`during past 7d`) cannot be parameterized.
- Filters are NQL equality, so pass `"*"` as the value to match everything.
- Synchronous execute returns at most 1,000 rows.
- The tool passes `parameters` keys without the leading `$`.

## Provenance warning

The current Python source only references `#mcp_remote_action_result`, `#mcp_workflow_result`, `#mcp_campaigns`, `#mcp_campaign_responses`, `#mcp_device_lookup` (as an example id) and "user lookup". The full catalog below comes from the stale compiled `nql_catalog.cpython-313.pyc` in the source folder, which no current `.py` file imports. **[pycache, unverified]**: confirm each query exists in the tenant, with these exact ids and parameters, before relying on it. If a call fails with a not-found error, the query has not been created.

## Parameters by query

| Query id | Parameters (pass `*` to ignore) | Source |
|----------|-------------------------------|--------|
| `#mcp_device_lookup` | `device_name`, `user_name` (last logged-in user). Returns `device.collector.uid` | pycache |
| `#mcp_user_lookup` | `user_name` (matches name, UPN or email). Returns `user.sid` | pycache |
| `#mcp_fleet_summary` | `site` | pycache |
| `#mcp_device_health` | `device_name` (7-day CPU, memory, disk, crashes, boots) | pycache |
| `#mcp_app_crashes` | `device_name`, `binary_name` (7 days) | pycache |
| `#mcp_device_top_processes` | `device_name` (24 h) | pycache |
| `#mcp_device_connectivity` | `device_name` (24 h Wi-Fi/adapter) | pycache |
| `#mcp_device_connections` | `device_name`, `destination_domain` (24 h) | pycache |
| `#mcp_device_software` | `device_name`, `package_name` | pycache |
| `#mcp_alerts` | `monitor_name`, `status` (7 days) | pycache |
| `#mcp_dex_score` | `device_name` (7 days) | pycache |
| `#mcp_remote_action_result` | `request_id`, `device_name` (`*` to ignore either) | python + pycache |
| `#mcp_workflow_result` | `request_id`, `workflow_id` | python (parameter names from the tool's `result_query`; query body not available) |
| `#mcp_campaigns` | unknown. Returns the `campaign_nql_id` for `nexthink_trigger_campaign` | python (name only), **unverified** |
| `#mcp_campaign_responses` | `request_id` (never `*`), `user_sid` (may be `*`) | python (tool note) |

Notes from the catalog [pycache]: `#mcp_device_health` may need its `include` clauses split if the tenant rejects several; `#mcp_alerts` joins `monitor.name`/`monitor.priority` and may need a different qualifier; `#mcp_dex_score` field names need checking in the NQL editor.

## NQL bodies

Full bodies are in the source `nql_catalog.cpython-313.pyc`. To recreate one, ask the user to validate it in Investigations first. Core shapes, all from the pycache:

```
#mcp_device_lookup
devices
| where device.name == $device_name and device.login.last_login_user_name == $user_name
| list device.name, device.uid, device.collector.uid, device.hardware.type, device.hardware.manufacturer, device.hardware.model, device.hardware.memory, device.operating_system.name, device.operating_system.platform, device.operating_system.build, device.login.last_login_user_name, device.last_seen, device.days_since_last_seen, device.boot.days_since_last_full_boot, device.collector.version, device.collector.local_ip, device.connectivity.last_connectivity_type, device.public_ip.ip_address, device.location.site, device.entity
| limit 200

#mcp_user_lookup
users
| where user.name == $user_name or user.upn == $user_name or user.ad.email_address == $user_name
| list user.name, user.upn, user.sid, user.ad.full_name, user.ad.email_address, user.ad.department, user.ad.job_title, user.ad.office, user.ad.country_code, user.type, user.last_seen
| limit 100

#mcp_remote_action_result
remote_action.executions during past 7d
| where request_id == $request_id and device.name == $device_name
| list time, request_time, device.name, remote_action.name, status, status_details, outputs, inputs, trigger_method, purpose, external_source, external_reference, request_id
| sort time desc
| limit 500
```

Never invent NQL or ids. If a query does not exist, tell the user which one to create.
