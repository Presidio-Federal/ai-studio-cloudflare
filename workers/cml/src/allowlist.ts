/**
 * Endpoints the generic tools may call, relative to /api/v0.
 * Users, groups, system settings and licensing are deliberately absent.
 */
const ID = "[^/]+";
const LAB = `/labs/${ID}`;
const NODE = `${LAB}/nodes/${ID}`;

const ALLOWED: Record<string, string[]> = {
  GET: [
    "/labs", `${LAB}(/.*)?`, "/populate_lab_tiles", "/system_information",
    "/node_definitions", `/node_definitions/${ID}`, `/node_definitions/${ID}/image_definitions`,
    "/simplified_node_definitions", "/image_definitions", `/image_definitions/${ID}`,
    "/list_image_definition_drop_folder",
  ],
  POST: ["/labs", "/import", `${LAB}/nodes`, `${LAB}/links`, `${LAB}/interfaces`],
  PUT: [`${LAB}/(start|stop|wipe)`, `${NODE}/state/(start|stop)`, `${NODE}/(wipe_disks|extract_configuration)`],
  PATCH: [LAB, NODE],
  DELETE: [LAB, NODE, `${LAB}/links/${ID}`, `${LAB}/interfaces/${ID}`],
};

export function checkEndpoint(method: string, pathname: string): void {
  // Refuse encoded slashes so one segment can't stand for several.
  if (/%2f|%5c/i.test(pathname) || !(ALLOWED[method] ?? []).some((p) => new RegExp(`^${p}$`).test(pathname))) {
    throw new Error(`endpoint not allowed: ${method} ${pathname}`);
  }
}
