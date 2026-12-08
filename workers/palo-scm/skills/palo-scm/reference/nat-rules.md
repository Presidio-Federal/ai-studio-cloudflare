# SCM NAT Rules

Type: `nat-rule`. Endpoint: `/config/network/v1/nat-rules`. [gist]

## !!!!! SAFETY !!!!!
- Candidate config only. Never push.
- **NAT updates are a full PUT with no merge.** [gist] The source docstring calls it "patch", but the code PUTs the payload unchanged. Send the **complete rule, including `disabled`**, or other fields are lost. [gist: asks for the full payload including `disabled`]
- To find a rule id, get it by name first. [gist: `scm_get_nat_rule_id`]
- Deletes fail if something still uses the object. [gist]

## Position
`position` is `pre` (default) or `post`; it is a query parameter on list and create. [gist]

## Payload shape [not from gist]
```
{
  "name": "snat-out",
  "from": ["trust"], "to": ["untrust"],
  "source": ["any"], "destination": ["any"],
  "service": "any",
  "source_translation": { "dynamic_ip_and_port": { "interface_address": { "interface": "ethernet1/1" } } },
  "disabled": false
}
```
Destination NAT uses `destination_translation`, for example `{ "translated_address": "10.0.0.5", "translated_port": 8080 }`.

## Workflow: enable or disable
1. `scm_get(type="nat-rule", folder=F, position="pre", name="snat-out")` returns the full rule and its id.
2. Change `disabled` in that object.
3. `scm_update(type="nat-rule", id=ID, payload=<full rule with new disabled>)`.
4. `scm_get(type="nat-rule", id=ID)` to verify.
