# Nexthink MCP Tool Parameters

Defaults and limits are from the Python server. [python]

## nexthink_nql_execute
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `query_id` | str | **required** | `#` + 2 to 255 of `a-z0-9_` |
| `parameters` | object | none | Names without `$`. `"*"` matches all on an equality filter |

Returns `query_id`, `executed_query`, `rows`, `execution_date_time`, `data` (list).

## nexthink_list_remote_actions
| `purpose` | str | `DATA_COLLECTION` | `REMEDIATION`, `ALL` or `*` |

## nexthink_describe_remote_action
| `remote_action_id` | str | **required** | NQL id from the list |

## nexthink_execute_remote_action
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `remote_action_id` | str | **required** | |
| `devices` | list[str] | **required** | Collector UIDs, 1 to 100 |
| `params` | object str to str | none | Action inputs |
| `approved` | bool | false | Required true for REMEDIATION |
| `expires_in_minutes` | int | none | Sent only if given |
| `reason` | str | generic text | Cut to 500 chars |

## nexthink_list_workflows
| `trigger_method` | str | `API` | |
| `active_only` | bool | true | |

## nexthink_describe_workflow
| `workflow_id` | str | **required** | |

## nexthink_trigger_workflow
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `workflow_id` | str | **required** | |
| `collector_uids`, `device_names`, `user_sids`, `user_upns` | list[str] | none | At least one value in total; max 100 devices and 100 users |
| `params` | object str to str | none | |
| `approved` | bool | false | **Always required** |

## nexthink_trigger_campaign
| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `campaign_nql_id` | str | **required** | From `#mcp_campaigns` |
| `user_sids` | list[str] | **required** | 1 to 100 |
| `parameters` | object str to str | none | Keys = campaign parameter ids |
| `expires_in_minutes` | int | 10080 | 1 to 525600 |
| `approved` | bool | false | **Always required** |

## nexthink_enrich
| `domain` | str | **required** | |
| `enrichments` | list[object] | **required** | 1 to 100, see enrichment.md |
| `approved` | bool | false | **Always required** |

## nexthink_api_request (Worker only, not in Python)
| `path` | str | **required** | Must start with `/api/` |
| `query` | object str to str | none | |
| `method` | `GET` | `GET` | Nothing else is accepted |
