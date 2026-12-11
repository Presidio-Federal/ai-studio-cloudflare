# Jamf Mobile Devices

## Search (replaces find_mobile_devices)
`jamf_list(path="/v2/mobile-devices/detail", query={...})` [python]

Same paging as computers (`page`, `page-size` cap 100, `sort`). RSQL clauses: [python]
- serial: `serialNumber=="F9..."`
- username: `username=="jdoe"`
- email: `emailAddress=="jdoe@example.com"`
- display name (partial): `displayName=="*iPad*"`
- udid: `udid=="..."`
- by id: `mobileDeviceId=="12"`

Combine with `;`. At least one clause is required. Single `section` value per call (see SKILL.md limitation); default search sections are GENERAL, HARDWARE, USER_AND_LOCATION, SECURITY.

## Get one mobile device (replaces get_mobile_device / dossier)
- Sectioned: `jamf_list(path="/v2/mobile-devices/detail", query={"filter": "mobileDeviceId==\"12\"", "section": "GENERAL"})`. [python]
- All sections: `jamf_get(path="/v2/mobile-devices/{id}/detail")`. [python]

Valid sections: GENERAL, HARDWARE, USER_AND_LOCATION, PURCHASING, SECURITY, APPLICATIONS, EBOOKS, NETWORK, SERVICE_SUBSCRIPTIONS, CERTIFICATES, PROFILES, USER_PROFILES, PROVISIONING_PROFILES, SHARED_USERS, GROUPS, EXTENSION_ATTRIBUTES. [python]
Default triage: GENERAL, HARDWARE, USER_AND_LOCATION, SECURITY. Dossier default: GENERAL, HARDWARE, USER_AND_LOCATION, SECURITY, NETWORK, PROFILES, CERTIFICATES, GROUPS, EXTENSION_ATTRIBUTES (APPLICATIONS and EBOOKS excluded as bulky). [python]

## History (replaces get_mobile_device_history)
Classic only: `jamf_get(api="classic", path="/mobiledevicehistory/id/{id}")` or `/mobiledevicehistory/serialnumber/{serial}`. [python]
Subsets: General, ManagementCommands, UserLocation, Audits, Applications, Ebooks. Default: General, ManagementCommands, Audits, Applications, UserLocation. [python]
