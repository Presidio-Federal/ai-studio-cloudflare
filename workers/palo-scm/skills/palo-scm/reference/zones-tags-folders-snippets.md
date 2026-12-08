# SCM Zones, Tags, Folders and Snippets

Types: `zone` (`/config/network/v1/zones`), `tag` (`/config/objects/v1/tags`), `folder` (`/config/setup/v1/folders`), `snippet` (`/config/setup/v1/snippets`). [gist]

Folders and snippets take **no folder argument**. A zone may use `snippet` instead of `folder`. [gist]

## Zones
- If `network` is missing on create the Worker sends `{"network": {"layer3": []}}`. [gist]
- Payload: `{"name": "trust", "network": {"layer3": []}}`. `layer2`, `virtual_wire`, `tap`, `external` are also valid network types. [not from gist]
- In a snippet: `scm_create(type="zone", snippet="<snippet>", payload=...)`.

## Tags
- Name max 127 characters. `color` and `comments` optional. [gist docstring]
- Colors in the source docstring: Red, Blue, Green, Orange, Purple, Gray, Yellow. This is an **example list, not enforced**. The payload is sent unchanged. [gist]
- Tags must exist before a rule references them. [gist]
- Payload: `{"name": "prod", "color": "Red", "comments": "..."}`.

## Folders
- Create: `scm_create(type="folder", payload={"name": "DG-East", "parent": "All Firewalls", "description": "..."})`. Add `description` only if non-empty. [gist]
- List: `scm_list(type="folder")` returns name, parent, id, display_name, snippets. [gist]
- For Panorama migrations the name is the device group and the top parent is `All Firewalls`. [gist]
- An existing folder returns an "already exists" error. [gist docstring]

## Snippets
- Create: `scm_create(type="snippet", payload={"name": "baseline", "description": "..."})`. Add `description` only if non-empty. [gist]
- List: `scm_list(type="snippet")` returns name, id, description, type. [gist]
- An existing snippet returns an "already exists" error. [gist docstring]
- Lab notes in the source (dated 2026-11-21, **not code behavior**): a duplicate snippet returned 409 "Name Not Unique", and a duplicate zone created with `snippet` returned 400 OBJECT_ALREADY_EXISTS. [gist comment]

## Associate a snippet with a folder
The Worker has no dedicated tool; use `scm_list` and `scm_api_request`:
1. `scm_list(type="folder")` and find the folder by name (keep its `id`, `name`, `parent`, `description`, `labels`, `snippets`).
2. If the snippet is already in its `snippets`, stop and report: `snippet {snippet} already exists in the associations of {folder}`. [gist: local 409, no SCM call]
3. If the folder is not found, report 404 `folder {folder} not found`. [gist]
4. `scm_api_request(method="PUT", path="/config/setup/v1/folders/{id}", body={name, parent, description, labels (only keys that are set), snippets: current + [snippet]})`. [gist]
