---
name: cml
description: Build and manage Cisco Modeling Labs (CML) labs, nodes, links, configs and tags through the cml_* tools.
---

# Cisco Modeling Labs

## Tools
| Tool | HTTP |
|---|---|
| cml_list, cml_get | GET |
| cml_create | POST |
| cml_update | PUT (start, stop, wipe) |
| cml_delete | DELETE |
| cml_api_request | any method, needed for PATCH |

Paths are relative to `/api/v0`, for example `/labs`. See `reference/tool-parameters.md`.

## Standard workflow
1. Find the lab. Users often give a title: `GET /populate_lab_tiles` and match `lab_title` to get the id.
2. Inspect before changing: nodes, links, interfaces.
3. Make the change. See `reference/labs-and-nodes.md`.
4. Read the state back and report what you saw.

## Safety rules
- Confirm with the user before wipe or delete. Both destroy data.
- One target at a time. Never loop deletes across labs or nodes unless the user named each one.
- Removing a lab or node: stop, then wipe, then delete. Check the state between steps.
- Only work on labs the user asked about.
