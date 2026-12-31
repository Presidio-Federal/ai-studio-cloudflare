import { credentialHeader, fetchWithRetry, normalizeBaseUrl, type AccessEnv, type ApiBackend } from "@ai-studio/shared";
import { checkEndpoint } from "./allowlist";

export interface CmlEnv extends AccessEnv {
  /** Worker secret. Fixed CML address. Never taken from a request, so the Access token can't be sent elsewhere. */
  CML_URL: string;
  /** Worker secrets: Cloudflare Access service token for the tunnel hostname. */
  CF_ACCESS_CLIENT_ID?: string;
  CF_ACCESS_CLIENT_SECRET?: string;
}

export function cmlBackend(request: Request, env: CmlEnv): ApiBackend {
  const base = () => {
    if (!env.CML_URL) throw new Error("CML_URL is not configured on the Worker");
    return `${normalizeBaseUrl(env.CML_URL)}/api/v0`;
  };
  const accessHeaders = (): Record<string, string> =>
    env.CF_ACCESS_CLIENT_ID && env.CF_ACCESS_CLIENT_SECRET
      ? { "CF-Access-Client-Id": env.CF_ACCESS_CLIENT_ID, "CF-Access-Client-Secret": env.CF_ACCESS_CLIENT_SECRET }
      : {};

  // Memoised for this request only.
  let token: Promise<string> | undefined;
  async function login(): Promise<string> {
    const given = credentialHeader(request, "x-cml-token");
    if (given) return given;
    const username = credentialHeader(request, "x-cml-username");
    // Passwords are not trimmed by us beyond what HTTP itself does to header values.
    const password = request.headers.get("x-cml-password");
    if (!username || !password) {
      throw new Error("CML credentials missing: send X-CML-Username and X-CML-Password, or X-CML-Token");
    }
    const res = await fetchWithRetry(`${base()}/authenticate`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...accessHeaders() },
      body: JSON.stringify({ username, password }),
      redirect: "manual", // an Access or login redirect must not be followed with credentials
    }, { retries: 0 });
    if (!res.ok) throw new Error(`CML login failed (${res.status})`); // never include body or credentials
    const jwt = await res.json().catch(() => undefined);
    if (typeof jwt !== "string") throw new Error("CML login returned an unexpected response");
    return jwt;
  }

  return {
    baseUrl: base,
    check: checkEndpoint,
    headers: async () => ({ ...accessHeaders(), authorization: `Bearer ${await (token ??= login())}` }),
  };
}
