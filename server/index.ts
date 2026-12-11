import { serve } from "@hono/node-server";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createApp } from "./app";
import { QbikDb } from "./db";

try {
  process.loadEnvFile(".env");
} catch {
  // .env is optional.
}

function normalizeBasePath(value: string | undefined): string {
  const raw = String(value ?? "").trim();
  if (!raw || raw === "/") return "";
  const withLeadingSlash = raw.startsWith("/") ? raw : `/${raw}`;
  const normalized = withLeadingSlash.replace(/\/+$/, "");
  if (!/^\/[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)*$/.test(normalized)) {
    throw new Error("QB_BASE_PATH must be a URL path such as /qbik.");
  }
  return normalized;
}

function findInlineBaseScriptHashes(indexPath: string): string[] {
  try {
    const html = readFileSync(indexPath, "utf8");
    const match = /<script[^>]*data-qbik-base[^>]*>([\s\S]*?)<\/script>/i.exec(html);
    if (!match) return [];
    const content = match[1]!.replace(/\r\n?/g, "\n");
    return [createHash("sha256").update(content).digest("base64")];
  } catch {
    return [];
  }
}

const port = Number(process.env.PORT ?? 3001);
const isProduction = process.env.NODE_ENV === "production";
const basePath = normalizeBasePath(process.env.QB_BASE_PATH);
const dataDir =
  process.env.QB_DATA_DIR ?? (isProduction && existsSync("/srv") ? "/srv/qbik-data" : join(process.cwd(), "data"));
const db = new QbikDb(join(dataDir, "qbik.db"));
const clientDir = join(import.meta.dirname, "client");
const serveClient = existsSync(clientDir);
const app = createApp({
  db,
  serveClient,
  clientDir,
  cookiePath: basePath || "/",
  scriptHashes: serveClient ? findInlineBaseScriptHashes(join(clientDir, "index.html")) : [],
});

function fetchHandler(request: Request): Response | Promise<Response> {
  if (basePath) {
    const url = new URL(request.url);
    if (url.pathname === basePath) {
      return new Response(null, {
        status: 308,
        headers: { location: `${basePath}/${url.search}` },
      });
    }
    if (url.pathname.startsWith(`${basePath}/`)) {
      url.pathname = url.pathname.slice(basePath.length) || "/";
      return app.fetch(new Request(url, request));
    }
  }
  return app.fetch(request);
}

const server = serve(
  {
    fetch: fetchHandler,
    port,
    hostname: "0.0.0.0",
  },
  (info) => {
    console.log(`Qbik listening on http://0.0.0.0:${info.port}`);
    if (basePath) console.log(`Base path: ${basePath}`);
    console.log(`Database: ${join(dataDir, "qbik.db")}`);
  },
);

function cleanup(): void {
  try {
    db.deleteExpiredData(Date.now());
  } catch (error) {
    console.error("Cleanup failed", error);
  }
}

cleanup();
const cleanupTimer = setInterval(cleanup, 5 * 60 * 1000);
cleanupTimer.unref();

function shutdown(signal: string): void {
  console.log(`Received ${signal}, shutting down`);
  clearInterval(cleanupTimer);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
