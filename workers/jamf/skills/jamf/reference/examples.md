# Jamf MCP: Examples

## Find a Mac by serial, then read health data
```
jamf_list(path="/v1/computers-inventory", query={"filter": "hardware.serialNumber==\"C02XYZ\"", "section": "GENERAL", "page-size": "1"})
jamf_get(path="/v1/computers-inventory/123", query={"section": "SECURITY"})
jamf_get(api="classic", path="/computerhistory/id/123/subset/Commands")
```

## Everything about one Mac (all sections, one call)
```
jamf_get(path="/v1/computers-inventory-detail/123")
```

## Find an iPad by name
```
jamf_list(path="/v2/mobile-devices/detail", query={"filter": "displayName==\"*iPad*\"", "section": "GENERAL"})
```

## Queue an inventory update (after finding the managementId)
```
jamf_create(path="/v2/mdm/commands", body={"clientData": [{"managementId": "<uuid>"}], "commandData": {"commandType": "DEVICE_INFORMATION"}})
```

## Add a Mac to a static group (after user confirmation)
```
jamf_get(api="classic", path="/computergroups/name/Lab%20Macs")
jamf_update(api="classic", path="/computergroups/id/45", body="<computer_group><computer_additions><computer><id>123</id></computer></computer_additions></computer_group>")
```

## Add a serial to a PreStage
```
jamf_get(path="/v2/computer-prestages/7/scope")
jamf_update(path="/v2/computer-prestages/7/scope", body={"serialNumbers": ["C02XYZ", "C02ABC"], "versionLock": 3})
```
