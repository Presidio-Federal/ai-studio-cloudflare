# Jamf Pro Accounts

Endpoint `/v1/accounts` (Pro API). Replaces manage_accounts (list, get, create, update, delete). [python]

## !!!!! SAFETY !!!!!
Accounts grant admin access. **Confirm with the user before create, update or delete.** Never print `plainPassword`. Delete only the exact account id the user named.

| Action | Call |
|--------|------|
| list | `jamf_list(path="/v1/accounts", query={"page": "0", "page-size": "100", "sort": "...", "filter": "..."})` |
| get | `jamf_get(path="/v1/accounts/{id}")` |
| create | `jamf_create(path="/v1/accounts", body={...})` |
| update | `jamf_update(path="/v1/accounts/{id}", body={...})` (only the fields to change; at least one is required) |
| delete | `jamf_delete(path="/v1/accounts/{id}")` (200 or 204 = deleted) |

## Body fields [python]
`username`, `plainPassword`, `realname`, `email`, `phone`, `ldapServerId`, `distinguishedName`, `siteId`, `accessLevel`, `privilegeLevel`, `changePasswordOnNextLogin`, `accountStatus`, `accountType`.

Create requires `username` and `plainPassword`. Defaults used by the Python tool when omitted: `ldapServerId` -1, `distinguishedName` "", `siteId` -1, `accessLevel` "FullAccess", `privilegeLevel` "ADMINISTRATOR", `changePasswordOnNextLogin` true, `accountStatus` "Enabled", `accountType` "DEFAULT". **These defaults grant full administrator access; ask the user for a lower `privilegeLevel` unless they want an admin.**
