# Jamf Computer Groups (Classic API)

## List groups (replaces list_computer_groups)
`jamf_list(api="classic", path="/computergroups")` returns `computer_groups` with `id`, `name`, `is_smart`. Filter by name client-side; by default show static groups only (`is_smart` false). [python]

## Add or remove a computer (replaces set_computer_group_membership)
**Ask the user to confirm first. Static groups only; never touch a smart group.** [python]

1. Resolve the group: `jamf_get(api="classic", path="/computergroups/id/{groupId}")` or `/computergroups/name/{name}` (URL-encode the name). If `is_smart` is true, stop. [python]
2. Resolve the computer id (search by serial, [computers.md](computers.md)). [python]
3. `jamf_update(api="classic", path="/computergroups/id/{groupId}", body=<XML string>)` with only the delta, so existing members are not replaced: [python]
   - add: `<computer_group><computer_additions><computer><id>123</id></computer></computer_additions></computer_group>`
   - remove: `<computer_group><computer_deletions><computer><id>123</id></computer></computer_deletions></computer_group>`
4. Re-read the group and report the new member count. [python]
5. A 401/403 here usually means the API role needs the **Update Static Computer Groups** privilege. [python]
