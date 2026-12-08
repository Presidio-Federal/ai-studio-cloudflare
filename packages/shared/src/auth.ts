import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

/** Public, non-secret IDs. Set in each Worker's wrangler.jsonc "vars". */
export interface AuthEnv {
  ENTRA_JWKS_URL: string;
  /** Comma-separated accepted issuers (v2.0 endpoint, optionally the sts.windows.net v1 issuer). */
  ENTRA_ISSUER: string;
  /** Optional. If set, the token's tid claim must match. */
  ENTRA_TENANT_ID?: string;
  /** Comma-separated list of accepted audiences. */
  ENTRA_AUDIENCES: string;
}

export interface Identity {
  name?: string;
  email?: string;
  oid?: string;
  claims: JWTPayload;
}

// createRemoteJWKSet caches keys internally; keep one per JWKS URL per isolate.
const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
function jwks(url: string) {
  let s = jwksCache.get(url);
  if (!s) {
    s = createRemoteJWKSet(new URL(url));
    jwksCache.set(url, s);
  }
  return s;
}

function unauthorized(description: string, resourceMetadata?: string): Response {
  const params = [`realm="mcp"`, `error="invalid_token"`, `error_description="${description}"`];
  if (resourceMetadata) params.push(`resource_metadata="${resourceMetadata}"`);
  return new Response(JSON.stringify({ error: "unauthorized", message: description }), {
    status: 401,
    headers: {
      "content-type": "application/json",
      "www-authenticate": `Bearer ${params.join(", ")}`,
    },
  });
}

/**
 * Validate "Authorization: Bearer <token>" against Entra ID.
 * Returns the Identity, or a ready-made 401 Response.
 * The Worker only validates; it never signs in and holds no client secret.
 */
export async function authenticate(
  request: Request,
  env: AuthEnv,
): Promise<{ identity: Identity } | { response: Response }> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return { response: unauthorized("Missing bearer token") };

  const list = (v?: string) => (v ?? "").split(",").map((a) => a.trim()).filter(Boolean);
  const audiences = list(env.ENTRA_AUDIENCES);
  const issuers = list(env.ENTRA_ISSUER);
  // Fail closed on misconfiguration (the old container did the same).
  if (!env.ENTRA_JWKS_URL || audiences.length === 0 || issuers.length === 0) {
    return { response: unauthorized("Server auth is not configured") };
  }
  try {
    const { payload } = await jwtVerify(match[1], jwks(env.ENTRA_JWKS_URL), {
      issuer: issuers,
      audience: audiences, // jose accepts any one of the list
      algorithms: ["RS256"],
      clockTolerance: 60, // same 60s skew the TS middleware allowed
      requiredClaims: ["sub", "iss", "exp", "iat", "aud"],
    });
    if (env.ENTRA_TENANT_ID && payload.tid && payload.tid !== env.ENTRA_TENANT_ID) {
      return { response: unauthorized("Invalid or expired token") };
    }
    return {
      identity: {
        name: payload.name as string | undefined,
        email: (payload.email ?? payload.preferred_username ?? payload.upn) as string | undefined,
        oid: payload.oid as string | undefined,
        claims: payload,
      },
    };
  } catch {
    // Do not echo jose's message; it can leak token details.
    return { response: unauthorized("Invalid or expired token") };
  }
}
