export interface FetchOptions {
  retries?: number;        // default 3
  baseDelayMs?: number;    // default 500
  timeoutMs?: number;      // default 45000
}

const RETRY_STATUS = new Set([429, 502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** fetch with timeout and exponential backoff (honours Retry-After). Retries only idempotent methods. */
export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  { retries = 3, baseDelayMs = 500, timeoutMs = 45_000 }: FetchOptions = {},
): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const canRetry = method === "GET" || method === "HEAD" || method === "PUT" || method === "DELETE";
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      if (!RETRY_STATUS.has(res.status) || !canRetry || attempt >= retries) return res;
      const ra = Number(res.headers.get("retry-after"));
      await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 10_000) : baseDelayMs * 2 ** attempt);
    } catch (e) {
      if (!canRetry || attempt >= retries) throw e;
      await sleep(baseDelayMs * 2 ** attempt);
    }
  }
}

/** Cap a response body so a huge payload can't blow up the agent's context. */
export async function readCapped(res: Response, maxBytes = 100_000): Promise<{ text: string; truncated: boolean }> {
  const text = await res.text();
  if (text.length <= maxBytes) return { text, truncated: false };
  return {
    text: text.slice(0, maxBytes) + `\n...[truncated ${text.length - maxBytes} chars; narrow the query or use pagination]`,
    truncated: true,
  };
}

/**
 * Follow pagination for list endpoints. `next` extracts the next path (or null)
 * from a page; items are collected up to maxItems.
 */
export async function paginate<T>(
  first: string,
  getPage: (path: string) => Promise<unknown>,
  extract: (page: unknown) => { items: T[]; next: string | null },
  maxItems = 500,
  maxPages = 20,
): Promise<{ items: T[]; truncated: boolean }> {
  const items: T[] = [];
  let path: string | null = first;
  for (let i = 0; path && i < maxPages; i++) {
    const { items: batch, next } = extract(await getPage(path));
    items.push(...batch);
    if (items.length >= maxItems) return { items: items.slice(0, maxItems), truncated: true };
    path = next;
  }
  return { items, truncated: path !== null };
}

/**
 * Cached OAuth client-credentials exchange for a vendor API.
 * Credentials are passed in per request and only the short-lived access token
 * is cached in memory (keyed by a hash, never logged). Do not call with stored secrets.
 */
const tokenCache = new Map<string, { token: string; exp: number }>();
async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function clientCredentialsToken(
  tokenUrl: string,
  clientId: string,
  clientSecret: string,
  scope?: string,
  opts: { skewMs?: number; force?: boolean } = {},
): Promise<string> {
  const key = await sha256(`${tokenUrl}|${clientId}|${clientSecret}|${scope ?? ""}`);
  const hit = tokenCache.get(key);
  if (!opts.force && hit && hit.exp > Date.now() + (opts.skewMs ?? 30_000)) return hit.token;
  const body = new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret });
  if (scope) body.set("scope", scope);
  const res = await fetchWithRetry(tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  }, { retries: 0 });
  if (!res.ok) throw new Error(`token exchange failed (${res.status})`); // never include body/credentials
  const j = (await res.json()) as { access_token: string; expires_in?: number };
  tokenCache.set(key, { token: j.access_token, exp: Date.now() + (j.expires_in ?? 300) * 1000 });
  return j.access_token;
}
