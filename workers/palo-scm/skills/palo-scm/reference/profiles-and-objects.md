# SCM Profiles and Other Objects

Allowlisted endpoints. [gist: OBJECT_ENDPOINTS]

| Type | Endpoint |
|------|----------|
| `external-dynamic-list` | `/config/objects/v1/external-dynamic-lists` |
| `application` | `/config/objects/v1/applications` (read-only, name lookup only) |
| `application-filter` | `/config/objects/v1/application-filters` |
| `application-group` | `/config/objects/v1/application-groups` |
| `schedule` | `/config/objects/v1/schedules` |
| `url-category` | `/config/security/v1/url-categories` |
| `anti-spyware-profile` | `/config/security/v1/anti-spyware-profiles` |
| `dns-security-profile` | `/config/security/v1/dns-security-profiles` |
| `vulnerability-protection-profile` | `/config/security/v1/vulnerability-protection-profiles` |
| `wildfire-anti-virus-profile` | `/config/security/v1/wildfire-anti-virus-profiles` |
| `url-access-profile` | `/config/security/v1/url-access-profiles` |
| `file-blocking-profile` | `/config/security/v1/file-blocking-profiles` |
| `profile-group` | `/config/security/v1/profile-groups` |

## Applications
- **Cannot be listed in full** (huge catalog). Look up by name only: `scm_list(type="application", names=["ssl", "web-browsing"])` or `scm_get(type="application", name="ssl")`. [gist]
- Page size 100 and a 120 s timeout for applications. [gist]
- A 404 on a name lookup means the object is absent, not an error. [gist]
- The type is read-only: create, update and delete are refused.

## Creating other objects
- `scm_create(type=..., folder=F, payload=...)`. The payload is sent unchanged. [gist]
- Payload shapes for these types are **[not from gist]** and are not documented here; read an existing object with `scm_list` first and copy its structure.
- Updates are a **full PUT**.
- `profile-group` references profiles by name; create the profiles first.
