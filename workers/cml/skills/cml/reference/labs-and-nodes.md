# Labs, nodes, links

Endpoints and bodies come from Cisco's `virl2_client` 2.11.0. **Unverified against a live CML.**

## Read
| What | Call |
|---|---|
| All labs with titles | `GET /populate_lab_tiles` |
| One lab / its state | `GET /labs/{lab}` / `GET /labs/{lab}/state` |
| Full topology | `GET /labs/{lab}/topology` |
| Nodes | `GET /labs/{lab}/nodes` query `data=true`, `operational=true` |
| One node's interfaces | `GET /labs/{lab}/nodes/{node}/interfaces` query `data=true`, `operational=true` |
| Links | `GET /labs/{lab}/links` query `data=true` **[not from virl2_client]** |
| Device types / images | `GET /simplified_node_definitions`, `GET /image_definitions` |
| Images for one type | `GET /node_definitions/{def}/image_definitions` |

## Build
1. `POST /labs` `{"title": "...", "description": "..."}` returns `id`.
2. `POST /labs/{lab}/nodes` `{"label": "R1", "node_definition": "iosv", "x": 0, "y": 0}`.
   Add query `populate_interfaces=true` to create the default interfaces. Optional body fields: `configuration`, `tags`.
3. Interfaces: `POST /labs/{lab}/interfaces` `{"node": "<node id>", "slot": 0}` (`slot` optional).
4. Link: `POST /labs/{lab}/links` `{"src_int": "<interface id>", "dst_int": "<interface id>"}`.
   Use physical interfaces that have no link yet.

Space nodes so they do not overlap on the canvas.

## Configure and tag
- Config: `cml_api_request` PATCH `/labs/{lab}/nodes/{node}` `{"configuration": "hostname R1"}`.
  CML normally accepts this only on a wiped node.
- Tags: PATCH the same path with `{"tags": ["core"]}`. This replaces the list, so read it first.
- Find by tag: list nodes with `data=true` and filter.
- Port forwarding tags use `pat:<external>:<internal>`. Before adding one, check the lab's existing tags.
  The default external range is 4400-4999.

## Run
| What | Call (`cml_update`, no body) |
|---|---|
| Lab | `PUT /labs/{lab}/start`, `/stop`, `/wipe` |
| Node | `PUT /labs/{lab}/nodes/{node}/state/start` or `/state/stop` |
| Wipe node | `PUT /labs/{lab}/nodes/{node}/wipe_disks` |

Start and stop by tag: find the matching nodes, then call each one.

## Remove
`DELETE /labs/{lab}`, `DELETE /labs/{lab}/nodes/{node}`, `DELETE /labs/{lab}/links/{link}`.
