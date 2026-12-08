# Remote actions

All behavior below is from the Python server. [python]

## Flow

1. `nexthink_list_remote_actions` (default `purpose=DATA_COLLECTION`; `REMEDIATION` for fixes; `ALL` or `*` for everything). Each item: `id` (the NQL id), `uuid`, `name`, `purpose`, `api_enabled`, `manual_enabled`, `workflow_enabled`, `windows`, `macos`, `run_as`, `timeout_seconds`, `input_names`, `output_names`.
2. `nexthink_describe_remote_action(remote_action_id)` for full `inputs` and `outputs` and a `remediation` flag.
3. Get the Collector UIDs from `#mcp_device_lookup` (`device.collector.uid`).
4. `nexthink_execute_remote_action`.
5. Read the result with `#mcp_remote_action_result` using the returned `request_id` (the response includes a ready-made `result_query`).

## What the tool enforces

- `remote_action_id` required; `devices` needs at least one non-empty Collector UID, at most **100**.
- It fetches the action details first. If `targeting.apiEnabled` is false the call fails (`Remote action ... is not enabled for the API`). Turning on API targeting is done in Nexthink, not here.
- If the action's `purpose` includes `REMEDIATION` and `approved` is not true, it returns `approval_required: true` with the name, purpose and devices. Confirm with the user, then repeat with `approved=true`.
- Body sent: `remoteActionId`, `params` (all values stringified), `devices`, `triggerInfo` with `externalSource: HaiNexthinkMCP` and `reason` (default "Triggered from the Nexthink MCP server", cut to 500 chars), and `expiresInMinutes` only when you pass it.
- Endpoints: `GET /api/v1/act/remote-action`, `GET /api/v1/act/remote-action/details?nql-id=`, `POST /api/v1/act/execute`.

## Safety

- Give a clear `reason` so the Nexthink audit trail is useful.
- DATA_COLLECTION actions need no `approved` flag, but run them only when the user asked for that diagnostic and device.
- Never run a remediation across a fleet because one device looked bad. One confirmation per target set.
- Execution is asynchronous. A `request_id` does not mean the action finished.

## Unverified

Input value formats for specific actions are not in the source. Read them from `describe` and ask the user if unsure.
