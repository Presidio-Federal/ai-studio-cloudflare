/**
 * Validate an API path supplied by the agent. Must be a relative path
 * starting with "/", never a full URL, so a tool can't be pointed at another host.
 */
export function validatePath(path: unknown): string {
  if (typeof path !== "string" || path.length === 0) throw new Error("path is required");
  if (!path.startsWith("/")) throw new Error("path must start with /");
  if (path.startsWith("//") || path.includes("\\")) throw new Error("invalid path");
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) throw new Error("full URLs are not allowed");
  if (/[\u0000-\u001f]/.test(path)) throw new Error("invalid characters in path");
  const [pathname] = path.split(/[?#]/, 1);
  let decoded = pathname;
  try { decoded = decodeURIComponent(pathname); } catch { throw new Error("invalid path encoding"); }
  if (decoded.split("/").includes("..")) throw new Error("path traversal is not allowed");
  return path;
}
