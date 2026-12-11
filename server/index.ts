import { serve } from "@hono/node-server";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createApp } from "./app";
import { QbikDb } from "./db";

try {
  process.loadEnvFile(".env");
} catch {
  // .env is optional.
}

const port = Number(process.env.PORT ?? 3001);
const isProduction = process.env.NODE_ENV === "production";
const dataDir =
  process.env.QB_DATA_DIR ?? (isProduction && existsSync("/srv") ? "/srv/qbik-data" : join(process.cwd(), "data"));
const db = new QbikDb(join(dataDir, "qbik.db"));
const clientDir = join(import.meta.dirname, "client");
const app = createApp({
  db,
  serveClient: existsSync(clientDir),
  clientDir,
});

const server = serve(
  {
    fetch: app.fetch,
    port,
    hostname: "0.0.0.0",
  },
  (info) => {
    console.log(`Qbik listening on http://0.0.0.0:${info.port}`);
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
