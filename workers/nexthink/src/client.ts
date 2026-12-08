/**
 * Nexthink API client. Port of utilities.py (credential resolution, OAuth2 token, nexthink_api_request).
 * Credentials come from the connector's X-NEXTHINK-* headers, are used only inside this request,
 * and are never stored or logged. Only the short-lived access token is cached in memory.
 */
const TOKEN_SCOPE = "service:integration";
const NEXTHINK_REGIONS = ["us", "eu", "pac", "meta"];
const TOKEN_TIMEOUT_MS = 30_000;   // DEFAULT_TIMEOUT in utilities.py
const API_TIMEOUT_MS = 60_000;     // httpx.AsyncClient(timeout=60.0)
const TOKEN_SKEW_S = 30;           // now < expires_at - 30
const USER_AGENT = "HaiNexthinkMCP/1.0 HaiModernNetworks";

export interface Creds { instance: string; region: string; apiUrl: string; clientId: string; secretKey: string }

/** Accept the portal, login, or API host and return [instance, region]. Same rules as _parse_instance. */
export function parseInstance(raw: string): [string, string] {
  let url = (raw ?? "").trim().replace(/\/+$/, "");
  if (!url) throw new Error("Nexthink host is empty");
  if (!url.includes("://")) url = `https://${url}`;
  let host = "";
  try { host = new URL(url).hostname; } catch { /* handled below */ }
  const labels = host.split(".");
  const bad = "Nexthink host must look like https://instance.region.nexthink.cloud. Region is one of us, eu, pac, meta.";
  if (labels.length < 4 || labels.slice(-2).join(".") !== "nexthink.cloud") throw new Error(bad);
  if (labels.length === 4 && NEXTHINK_REGIONS.includes(labels[1])) {
    let instance = labels[0];
    if (instance.endsWith("-login")) instance = instance.slice(0, -"-login".length);
    if (!instance) throw new Error("Nexthink host is missing the instance name");
    return [instance, labels[1]];
  }
  if (labels.length === 5 && labels[1] === "api" && NEXTHINK_REGIONS.includes(labels[2])) {
    if (!labels[0]) throw new Error("Nexthink host is missing the instance name");
    return [labels[0], labels[2]];
  }
  throw new Error(bad);
}

export function readCreds(request: Request): Creds {
  const h = (n: string) => request.headers.get(n)?.trim() || undefined;
  const host = h("x-nexthink-host");
  const clientId = h("x-nexthink-client-id");
  const secretKey = h("x-nexthink-secret-key");
  if (!host) throw new Error("Nexthink host not configured. Pass the X-NEXTHINK-HOST header on the connector.");
  if (!clientId) throw new Error("Nexthink client ID not configured. Pass the X-NEXTHINK-CLIENT-ID header on the connector.");
  if (!secretKey) throw new Error("Nexthink secret key not configured. Pass the X-NEXTHINK-SECRET-KEY header on the connector.");
  const [instance, region] = parseInstance(host);
  return { instance, region, apiUrl: `https://${instance}.api.${region}.nexthink.cloud`, clientId, secretKey };
}

const tokenCache = new Map<string, { token: string; expiresAt: number }>();
async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** POST https://<instance>-login.<region>.nexthink.cloud/oauth2/default/v1/token, HTTP Basic, scope service:integration. */
async function accessToken(c: Creds): Promise<string> {
  const key = await sha256(`${c.instance}|${c.region}|${c.clientId}|${c.secretKey}`);
  const now = Date.now() / 1000;
  const hit = tokenCache.get(key);
  if (hit && now < hit.expiresAt - TOKEN_SKEW_S) return hit.token;

  const url = `https://${c.instance}-login.${c.region}.nexthink.cloud/oauth2/default/v1/token`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      authorization: `Basic ${btoa(`${c.clientId}:${c.secretKey}`)}`,
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
    },
    body: new URLSearchParams({ grant_type: "client_credentials", scope: TOKEN_SCOPE }),
    signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
  });
  if (res.status !== 200) {
    // Body of a failed token call does not contain the secret; keep it short.
    throw new Error(`Failed to obtain Nexthink access token (${res.status}): ${(await res.text()).slice(0, 500)}`);
  }
  const j = (await res.json()) as { access_token?: string; expires_in?: number | string };
  if (!j.access_token) throw new Error("Nexthink token response did not include access_token");
  tokenCache.set(key, { token: j.access_token, expiresAt: now + (Number(j.expires_in ?? 900) || 900) });
  return j.access_token;
}

export type ApiResult = { ok: true; data: any } | { ok: false; error: string; status_code?: number };

export class NexthinkClient {
  constructor(private creds: Creds) {}

  /** One Nexthink API call. Mirrors nexthink_api_request: only HTTP 200 is success, error detail capped at 2000 chars, no retries. */
  async request(method: string, path: string, query?: Record<string, string>, body?: unknown): Promise<ApiResult> {
    const token = await accessToken(this.creds);
    const url = new URL(this.creds.apiUrl + path);
    for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);
    let res: Response;
    try {
      res = await fetch(url.toString(), {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          accept: "application/json",
          "user-agent": USER_AGENT,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(API_TIMEOUT_MS),
      });
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
    if (res.status !== 200) {
      const detail = (await res.text()).slice(0, 2000);
      return { ok: false, error: detail || `Nexthink request failed with status ${res.status}`, status_code: res.status };
    }
    try {
      return { ok: true, data: await res.json() };
    } catch {
      return { ok: false, error: "Nexthink response was not JSON", status_code: res.status };
    }
  }
}
