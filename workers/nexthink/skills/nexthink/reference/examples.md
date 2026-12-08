# Nexthink MCP Examples

## Look up a device and check its health
```
nexthink_nql_execute(query_id="#mcp_device_lookup", parameters={"device_name": "LAPTOP-123", "user_name": "*"})
  -> data[0]["device.collector.uid"]
nexthink_nql_execute(query_id="#mcp_device_health", parameters={"device_name": "LAPTOP-123"})
```
(Both queries are [pycache, unverified]. Confirm they exist.)

## Run a diagnostic remote action
```
nexthink_list_remote_actions()                      # DATA_COLLECTION by default
nexthink_describe_remote_action(remote_action_id="#some_action")
nexthink_execute_remote_action(remote_action_id="#some_action", devices=["<collector uid>"], reason="Ticket 123: slow laptop")
  -> request_id
nexthink_nql_execute(query_id="#mcp_remote_action_result", parameters={"request_id": "<id>", "device_name": "*"})
```

## Run a remediation (needs the user's OK)
```
nexthink_execute_remote_action(remote_action_id="#fix", devices=["<uid>"])
  -> {"ok": false, "approval_required": true, ...}
# Show the user the action and device, wait for a yes, then:
nexthink_execute_remote_action(remote_action_id="#fix", devices=["<uid>"], approved=true, reason="...")
```

## Trigger a workflow
```
nexthink_list_workflows()
nexthink_describe_workflow(workflow_id="#wf")
nexthink_trigger_workflow(workflow_id="#wf", collector_uids=["<uid>"])          # refused, shows targets
nexthink_trigger_workflow(workflow_id="#wf", collector_uids=["<uid>"], approved=true)
nexthink_nql_execute(query_id="#mcp_workflow_result", parameters={"request_id": "<id>", "workflow_id": "#wf"})
```

## Send a campaign
```
nexthink_nql_execute(query_id="#mcp_user_lookup", parameters={"user_name": "jane@example.com"})   -> user.sid
nexthink_trigger_campaign(campaign_nql_id="#camp", user_sids=["S-1-..."], approved=true)          # only after the user confirmed
nexthink_nql_execute(query_id="#mcp_campaign_responses", parameters={"request_id": "<requestId>", "user_sid": "*"})
```
