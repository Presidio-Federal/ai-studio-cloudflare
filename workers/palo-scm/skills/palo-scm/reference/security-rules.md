# SCM Security Rules

Type: `security-rule`. Endpoint: `/config/security/v1/security-rules`. [gist]

## !!!!! SAFETY !!!!!
- Candidate config only. Never push.
- `scm_update` **merges** for security rules: the Worker reads the current rule, drops `id`, `folder`, `snippet`, `device`, `policy_type`, overlays your payload, then PUTs. [gist] If the read is not HTTP 200 that status is returned with step `read current rule` and nothing is sent. [gist]
- `merge: false` is a plain PUT that **replaces** the rule. Use it only when sending a complete rule.
- Rule order is the creation order within the position. Creating in the wrong order cannot be fixed by update.

## Position
`position` is `pre` (default) or `post`. It is a query parameter on list and create. [gist]

## Payload shape [not from gist]
```
{
  "name": "allow-web",
  "from": ["trust"], "to": ["untrust"],
  "source": ["any"], "destination": ["web-servers"],
  "application": ["web-browsing", "ssl"],
  "service": ["application-default"],
  "action": "allow",
  "source_user": ["any"], "category": ["any"],
  "log_end": true,
  "profile_setting": { "group": ["best-practice"] },
  "disabled": false
}
```
`action`: `allow`, `deny`, `drop`. Referenced addresses, services, tags and zones must already exist.

## Workflow
1. **Read:** `scm_list(type="security-rule", folder=F, position="pre", name=...)` or `scm_get(type="security-rule", folder=F, name=...)` to get the id.
2. **Create:** `scm_create(type="security-rule", folder=F, position="pre", payload=...)`.
3. **Change a field:** `scm_update(type="security-rule", id=ID, payload={"disabled": true})` (merge).
4. **Verify** with `scm_get(type="security-rule", id=ID)`.
5. **Delete only when asked:** `scm_delete(type="security-rule", id=ID)`.
