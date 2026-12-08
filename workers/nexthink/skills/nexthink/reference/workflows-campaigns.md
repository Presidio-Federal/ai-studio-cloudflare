# Workflows and campaigns

All behavior below is from the Python server. [python]

## Workflows

1. `nexthink_list_workflows` (`trigger_method` default `API`, `active_only` default true). The Worker calls `GET /api/v1/workflows` once for each dependency `DEVICE`, `USER`, `USER_AND_DEVICE`, `NONE`, de-duplicates by id or uuid, and adds `dependency` to each item. If some calls fail it returns the rest with `partial_errors`; if all fail, `ok: false`. An empty list means no API-enabled workflow exists.
2. `nexthink_describe_workflow(workflow_id)` calls `GET /api/v1/workflows/details?nqlId=` and returns the summary plus the full `configuration`, which shows required inputs.
3. `nexthink_trigger_workflow` posts to `POST /api/v2/workflows/execute` with `workflowId`, `devices` (`collectorUid` or `name` entries), `users` (`sid` or `upn` entries) and stringified `params`.

Enforced in code:
- At least one of `collector_uids`, `device_names`, `user_sids`, `user_upns` (empty strings are dropped).
- At most 100 devices and 100 users.
- **`approved=true` always required**, checked after validation. The refusal echoes the devices and users so you can show them to the user.
- Returns `request_id` (`requestUuid`) and `execution_ids`. Read the outcome with `#mcp_workflow_result` (`request_id`, `workflow_id`).

## Campaigns

`nexthink_trigger_campaign` shows a survey to employees. Treat it like sending an email to real people.

- `campaign_nql_id` comes from the saved query `#mcp_campaigns` (its parameters are unverified).
- `user_sids` come from `#mcp_user_lookup` (`user.sid`). At least 1, at most 100.
- `expires_in_minutes` defaults to 10080 (7 days), must be an integer from 1 to 525600.
- `parameters` keys must match the campaign's parameter ids exactly; values are stringified.
- **`approved=true` always required.** Confirm the campaign, the exact recipients and the expiry with the user first.
- Endpoint `POST /api/v1/euf/campaign/trigger`, body `campaignNqlId`, `userSid`, `expiresInMinutes`, `parameters`. Returns one `requestId` per user in `requests`.
- Read answers with `#mcp_campaign_responses`: pass each `requests[].requestId` as `request_id` (never `*`); `user_sid` may be `*`.

## Unverified

The meaning of workflow `status` values and the exact shape of `requests` entries are not in the source. Report them as returned.
