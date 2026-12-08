/** Resource type -> SCM endpoint allowlist. Generic tools can only reach these paths. */
export interface Resource {
  path: string;
  /** Scope query param: "folder" (default), or "none" for global resources. */
  scope?: "folder" | "none";
  /** Rules take position=pre|post. */
  positioned?: boolean;
  /** Zones accept snippet instead of folder. */
  snippetScope?: boolean;
  /** Only GET by name/list allowed. */
  readOnly?: boolean;
  /** Listing without a name is refused (huge catalog, e.g. applications). */
  nameOnly?: boolean;
  /** Page size used for listing (default 500). */
  limit?: number;
  /** Read timeout in ms (default 30s, as in the Python server). */
  timeoutMs?: number;
}

const obj = (n: string, extra: Partial<Resource> = {}): Resource => ({ path: `/config/objects/v1/${n}`, ...extra });
const sec = (n: string, extra: Partial<Resource> = {}): Resource => ({ path: `/config/security/v1/${n}`, ...extra });

export const RESOURCES: Record<string, Resource> = {
  address: obj("addresses"),
  "address-group": obj("address-groups"),
  service: obj("services"),
  "service-group": obj("service-groups"),
  tag: obj("tags"),
  "security-rule": sec("security-rules", { positioned: true }),
  "nat-rule": { path: "/config/network/v1/nat-rules", positioned: true },
  zone: { path: "/config/network/v1/zones", snippetScope: true },
  folder: { path: "/config/setup/v1/folders", scope: "none" },
  snippet: { path: "/config/setup/v1/snippets", scope: "none" },
  application: obj("applications", { readOnly: true, nameOnly: true, limit: 100, timeoutMs: 120_000 }),
  "external-dynamic-list": obj("external-dynamic-lists"),
  "url-category": sec("url-categories"),
  "application-filter": obj("application-filters"),
  "application-group": obj("application-groups"),
  schedule: obj("schedules"),
  "anti-spyware-profile": sec("anti-spyware-profiles"),
  "dns-security-profile": sec("dns-security-profiles"),
  "vulnerability-protection-profile": sec("vulnerability-protection-profiles"),
  "wildfire-anti-virus-profile": sec("wildfire-anti-virus-profiles"),
  "url-access-profile": sec("url-access-profiles"),
  "file-blocking-profile": sec("file-blocking-profiles"),
  "profile-group": sec("profile-groups"),
};

export const RESOURCE_TYPES = Object.keys(RESOURCES) as [string, ...string[]];

/** The Python server used endpoint names (plural, e.g. "external-dynamic-lists"); accept those too. */
const ALIASES: Record<string, string> = {};
for (const [k, r] of Object.entries(RESOURCES)) ALIASES[r.path.split("/").pop()!] = k;

export function canonicalType(type: string): string {
  return RESOURCES[type] ? type : ALIASES[type] ?? type;
}

export function resource(type: string): Resource {
  const r = RESOURCES[canonicalType(type)];
  if (!r) throw new Error(`unknown type "${type}"; use one of: ${RESOURCE_TYPES.join(", ")}`);
  return r;
}
