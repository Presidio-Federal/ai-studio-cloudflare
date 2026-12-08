import { clientCredentialsToken, fetchWithRetry, readCapped } from "@ai-studio/shared";
import { resource } from "./resources";

export const DEFAULT_FOLDER = "Migration";
export const API_BASE = "https://api.strata.paloaltonetworks.com";
export const TOKEN_URL = "https://auth.apps.paloaltonetworks.com/am/oauth2/access_token";
const SKEW_MS = 120_000; // refresh 120s before expiry

export interface Creds { tsgId: string; clientId: string; clientSecret: string; folder: string }

export function readCreds(request: Request): Creds {
  const h = (n: string) => request.headers.get(n)?.trim();
  const tsgId = h("x-scm-tsg-id"), clientId = h("x-scm-client-id"), clientSecret = h("x-scm-client-secret");
  if (!tsgId) throw new Error("X-SCM-TSG-ID header is not configured on the connector");
  if (!clientId) throw new Error("X-SCM-CLIENT-ID header is not configured on the connector");
  if (!clientSecret) throw new Error("X-SCM-CLIENT-SECRET header is not configured on the connector");
  return { tsgId, clientId, clientSecret, folder: h("x-scm-folder") || DEFAULT_FOLDER };
}

export interface ScmResult { status: number; ok: boolean; data: unknown; truncated?: boolean }

export class ScmClient {
  constructor(private creds: Creds) {}

  private token(force = false) {
    const c = this.creds;
    return clientCredentialsToken(TOKEN_URL, c.clientId, c.clientSecret, `tsg_id:${c.tsgId}`, { skewMs: SKEW_MS, force });
  }

  /** Authenticated call; retries once with a fresh token on 401. */
  async request(method: string, path: string, query?: Record<string, string | number | undefined>, body?: unknown, timeoutMs?: number): Promise<ScmResult> {
    const url = new URL(API_BASE + path);
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    for (let attempt = 0; ; attempt++) {
      const headers: Record<string, string> = { accept: "application/json", authorization: `Bearer ${await this.token(attempt > 0)}` };
      if (body !== undefined) headers["content-type"] = "application/json";
      const res = await fetchWithRetry(url.toString(), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, timeoutMs ? { timeoutMs } : {});
      if (res.status === 401 && attempt === 0) { await res.body?.cancel(); continue; }
      const { text, truncated } = await readCapped(res);
      let data: unknown = text;
      if (!truncated) { try { data = text ? JSON.parse(text) : null; } catch { /* keep text */ } }
      return { status: res.status, ok: res.status >= 200 && res.status < 300, data, ...(truncated ? { truncated } : {}) };
    }
  }

  /** Scope query for a resource: folder (or snippet for zones). */
  scope(type: string, folder?: string, snippet?: string, position?: string): Record<string, string> {
    const r = resource(type);
    const q: Record<string, string> = {};
    if (r.scope !== "none") {
      if (snippet && r.snippetScope) q.snippet = snippet;
      else q.folder = folder || this.creds.folder; // default "Migration" (or X-SCM-FOLDER)
    }
    if (r.positioned) q.position = position === "post" ? "post" : "pre";
    return q;
  }

  /** List every item (offset paging, dedupe by id), up to maxPages. */
  async listAll(type: string, q: Record<string, string>, name?: string) {
    const r = resource(type);
    const limit = r.limit ?? 500;
    if (r.nameOnly && !name) throw new Error(`type "${type}" cannot be listed in full; look it up by name or names`);
    if (name) q = { ...q, name };
    const seen = new Set<string>();
    const items: any[] = [];
    let offset = 0, total: number | undefined;
    for (let page = 0; page < 100; page++) {
      const res = await this.request("GET", r.path, { ...q, limit, offset }, undefined, r.timeoutMs);
      if (!res.ok) {
        if (name && res.status === 404) return { items: [], ok: true as const };
        return { ok: false as const, status: res.status, data: res.data, items };
      }
      const d = res.data as any;
      const batch: any[] = Array.isArray(d) ? d : d?.data ?? [];
      total = typeof d?.total === "number" ? d.total : total;
      for (const it of batch) {
        const key = it?.id ?? JSON.stringify(it);
        if (!seen.has(key)) { seen.add(key); items.push(it); }
      }
      offset += batch.length;
      if (name || batch.length === 0 || (total !== undefined ? offset >= total : batch.length < limit)) break;
    }
    return { items, ok: true as const };
  }

  /** Exact-name lookups (limit 10 each). 404 means absent; other errors are reported. */
  async getByNames(type: string, q: Record<string, string>, names: string[]) {
    const r = resource(type);
    const items: any[] = [];
    for (const name of names) {
      const res = await this.request("GET", r.path, { ...q, name, limit: 10 }, undefined, r.timeoutMs);
      if (res.status === 404) continue;
      if (!res.ok) return { ok: false as const, status: res.status, data: res.data, items };
      const d = res.data as any;
      const batch: any[] = Array.isArray(d) ? d : d?.data ?? (d && d.name ? [d] : []);
      items.push(...batch.filter((i) => i?.name === name));
    }
    return { ok: true as const, items };
  }
}
