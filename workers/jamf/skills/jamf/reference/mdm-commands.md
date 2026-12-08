# Jamf MDM Commands

## !!!!! SAFETY !!!!!
Only these commands may be sent. **The Worker does not enforce the allowlist; you must.** [python]

| Name (aliases) | Pro `commandType` | Classic fallback |
|----------------|-------------------|------------------|
| `DEVICE_INFORMATION` (`UPDATE_INVENTORY`, `INVENTORY`) | `DEVICE_INFORMATION` | `UpdateInventory` |
| `BLANK_PUSH` (`CHECK_IN`) | none (Classic only) | `BlankPush` |
| `RESTART_DEVICE` (`RESTART`) | `RESTART_DEVICE` | `RestartDevice` |
| `SECURITY_INFO` | `SECURITY_INFO` | none |
| `PROFILE_LIST` | `PROFILE_LIST` | none |
| `CERTIFICATE_LIST` | `CERTIFICATE_LIST` | none |
| `INSTALLED_APPLICATION_LIST` | same | none |
| `MANAGED_APPLICATION_LIST` | same | none |
| `LOG_OUT_USER` (`LOGOUT`) | `LOG_OUT_USER` | none |

**Blocked, never send:** ERASE_DEVICE, ENABLE_LOST_MODE, DISABLE_LOST_MODE, PLAY_LOST_MODE_SOUND, DEVICE_LOCK, CLEAR_PASSCODE, DELETE_USER, SET_RECOVERY_LOCK, SHUT_DOWN_DEVICE, SET_AUTO_ADMIN_PASSWORD, ENABLE_REMOTE_DESKTOP, DISABLE_REMOTE_DESKTOP. If the user asks for one, refuse and explain.
`RESTART_DEVICE` and `LOG_OUT_USER` need explicit user confirmation first. [python]

## Queue a command (replaces send_mdm_command)
1. Resolve the device and its **managementId** (`general.managementId` for computers via `/v1/computers-inventory/{id}?section=GENERAL`; mobile via `/v2/mobile-devices/{id}`). [python]
2. `jamf_create(path="/v2/mdm/commands", body={"clientData": [{"managementId": "<uuid>"}], "commandData": {"commandType": "DEVICE_INFORMATION"}})`. [python]
3. On 403, the API role lacks the MDM command privilege (or the token predates a role change); report it. [python]
4. Computers only, for `BLANK_PUSH` / `DEVICE_INFORMATION` / `RESTART_DEVICE`, fallback: `jamf_create(api="classic", path="/computercommands/command/{ClassicName}/id/{computerId}")`. [python]
5. Tell the user the command is queued and how to check status.

## List commands (replaces list_mdm_commands)
- Pro: `jamf_list(path="/v2/mdm/commands", query={"page": "0", "page-size": "100", "filter": "clientManagementId==\"<uuid>\""})`. Needs the Read MDM Commands privilege. [python]
- Classic history (more reliable with typical roles): computers `/computerhistory/id/{id}`, mobile `/mobiledevicehistory/id/{id}`; read the `commands` (computers) or `management_commands` (mobile) block with `pending`, `completed`, `failed` lists. [python]
- Summarize per command: name, status bucket, issued time, last push, failure time. Cap at about 50 items.
