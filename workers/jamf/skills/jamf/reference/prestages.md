# Jamf Computer PreStages (ADE)

## List (replaces list_prestages)
- `jamf_list(path="/v3/computer-prestages", query={"page": "0", "page-size": "100"})`; if 404, try `/v2/computer-prestages`. [python]
- Scope overview (serials per PreStage): `jamf_get(path="/v2/computer-prestages/scope")`, read `serialsByPrestageId`. [python]
- Fields of interest: `id`, `displayName`, `mandatory`, `mdmRemovable`, `supportPhoneNumber`, `supportEmailAddress`, `department`, site. [python]
- Needs Read Computer PreStage Enrollments. If none exist, a PreStage must be created in Jamf Pro (Apple Business Manager required).

## Assign or unassign a serial (replaces assign_prestage_serial)
**Ask the user to confirm first.** Uppercase the serial. [python]
1. Resolve the PreStage id (by `displayName` from the list).
2. `jamf_get(path="/v2/computer-prestages/{id}/scope")`: read `assignments[].serialNumber` and `versionLock` (0 if absent). If empty, fall back to `serialsByPrestageId[id]` from the scope overview.
3. Build the new serial list: add the serial (no-op if present) or remove it (no-op if absent), de-duplicated, order preserved.
4. `jamf_update(path="/v2/computer-prestages/{id}/scope", body={"serialNumbers": [...], "versionLock": <n>})`.
5. Errors: **409** = versionLock conflict, re-read and retry. **400** = invalid serial (it must exist in Apple Business Manager and be assigned to this Jamf MDM server). 403 = needs Update Computer PreStage Enrollments. [python]

## Wait for enrollment (replaces wait_for_device)
Poll until a serial appears, for after ADE enrollment: [python]
- computers: `jamf_list(path="/v1/computers-inventory", query={"filter": "hardware.serialNumber==\"<serial>\"", "section": "GENERAL", "page-size": "1"})`
- mobile: `jamf_list(path="/v2/mobile-devices", query={...serial filter})`
- Poll every 5 s (1 to 60), up to 60 s by default (cap 300 s). Stop when `results` is non-empty and report the device; otherwise report not enrolled yet.
