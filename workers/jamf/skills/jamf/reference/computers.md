# Jamf Computers

## Search (replaces find_devices)
`jamf_list(path="/v1/computers-inventory", query={...})` [python]

| query key | value |
|-----------|-------|
| `filter` | RSQL, clauses joined with `;` (AND) |
| `page` | 0-based, default 0 |
| `page-size` | default 25, cap 100 |
| `sort` | default `general.name:asc` |
| `section` | **one** of GENERAL, HARDWARE, OPERATING_SYSTEM, USER_AND_LOCATION (see the repeated-parameter limitation in SKILL.md) |

RSQL clauses (quote values with `"`, escape `"` and `\`): [python]
- serial: `hardware.serialNumber=="C02XYZ"`
- username: `userAndLocation.username=="jdoe"`
- email: `userAndLocation.email=="jdoe@example.com"`
- hostname (partial): `general.name=="*MacBook*"`
- by id: `id=="123"`

Example filter: `hardware.serialNumber=="C02XYZ";userAndLocation.username=="jdoe"`. At least one clause is required. Results are under `results`; the total is `totalCount`.

Useful identity fields: `id`, `udid`, `general.name`, `general.lastContactTime`, `general.reportDate`, `general.lastIpAddress`, `general.managementId`, `general.remoteManagement.managed`, `general.mdmCapable.capable`, `hardware.serialNumber`, `hardware.model`, `operatingSystem.version`, `userAndLocation.username`. [python]

## Get one computer (replaces get_device / dossier)
- Preferred: `jamf_get(path="/v1/computers-inventory/{id}", query={"section": "GENERAL"})`. [python]
- All sections: `jamf_get(path="/v1/computers-inventory-detail/{id}")`. [python]
- Resolve a serial to an id first with the search above.

Valid sections: GENERAL, DISK_ENCRYPTION, PURCHASING, APPLICATIONS, STORAGE, USER_AND_LOCATION, CONFIGURATION_PROFILES, PRINTERS, SERVICES, HARDWARE, LOCAL_USER_ACCOUNTS, CERTIFICATES, ATTACHMENTS, PLUGINS, PACKAGE_RECEIPTS, FONTS, SECURITY, OPERATING_SYSTEM, LICENSED_SOFTWARE, IBEACONS, SOFTWARE_UPDATES, EXTENSION_ATTRIBUTES, CONTENT_CACHING, GROUP_MEMBERSHIPS. [python]

Default triage set: GENERAL, HARDWARE, OPERATING_SYSTEM, USER_AND_LOCATION, SECURITY. Dossier default adds STORAGE, DISK_ENCRYPTION, CONFIGURATION_PROFILES, LOCAL_USER_ACCOUNTS, CERTIFICATES, EXTENSION_ATTRIBUTES, GROUP_MEMBERSHIPS (APPLICATIONS excluded as bulky). [python]

## Health scorecard (replaces get_device_health)
Gather: GENERAL, HARDWARE, OPERATING_SYSTEM, USER_AND_LOCATION, SECURITY, STORAGE, DISK_ENCRYPTION sections, plus pending MDM commands from history ([mdm-commands.md](mdm-commands.md)). [python]
Report in plain language: last check-in age in days (from `general.lastContactTime`), OS version, FileVault/disk encryption, security flags, free storage, MDM capable/managed, pending command count. The exact scoring thresholds of the Python tool are not documented here; do not invent numeric scores.

## History / timeline (replaces get_device_history)
Classic API only: `jamf_get(api="classic", path="/computerhistory/id/{id}")` or `/computerhistory/serialnumber/{serial}`. [python]
Subsets (append as `/subset/<name>`): General, ComputerUsageLogs, Audits, PolicyLogs, CasperRemoteLogs, ScreenSharingLogs, CasperImagingLogs, Commands, UserLocation, MacAppStoreApplications. Troubleshooting default: General, PolicyLogs, Commands, MacAppStoreApplications, Audits, ComputerUsageLogs. [python]
Build a chronological summary from policy logs, commands, app installs and audits.
