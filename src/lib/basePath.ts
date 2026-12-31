export const APP_ROUTE_SEGMENTS = new Set([
  "blind",
  "find",
  "history",
  "account",
  "login",
  "register",
  "pad",
]);

/**
 * The app may be mounted at the domain root or under a path prefix such as
 * /qbik. Tailscale Serve strips the prefix before forwarding, so the server
 * cannot tell us the public base path. Infer it from the URL segments before
 * the first known app route. A base with no route after it (for example
 * /qbik) uses every segment.
 */
export function inferBasePath(pathname: string): string {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return "";
  const routeIndex = segments.findIndex((segment) => APP_ROUTE_SEGMENTS.has(segment));
  const baseSegments = routeIndex >= 0 ? segments.slice(0, routeIndex) : segments;
  return baseSegments.length > 0 ? `/${baseSegments.join("/")}` : "";
}

export function getBasePath(): string {
  if (typeof document === "undefined") return "";
  try {
    return new URL(document.baseURI).pathname.replace(/\/$/, "");
  } catch {
    return inferBasePath(window.location.pathname);
  }
}

export function getRouterBasename(): string {
  return getBasePath() || "/";
}
