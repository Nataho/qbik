import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { QbikDb } from "./db";

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("QbikDb migrations", () => {
  it("infers category and puzzle for legacy sessions from their latest solve", () => {
    const dir = mkdtempSync(join(tmpdir(), "qbik-db-test-"));
    dirs.push(dir);
    const path = join(dir, "legacy.db");
    const legacy = new DatabaseSync(path);
    legacy.exec(`
      CREATE TABLE solve_sessions (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        name TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        ended_at INTEGER
      );
      CREATE TABLE solves (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        scramble TEXT NOT NULL,
        raw_ms INTEGER NOT NULL,
        penalty TEXT NOT NULL DEFAULT 'none',
        category TEXT NOT NULL DEFAULT 'random',
        puzzle TEXT NOT NULL DEFAULT '3x3',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      INSERT INTO solve_sessions (id, account_id, name, started_at, ended_at)
      VALUES ('s1', 'a1', 'Session 1', 1, 2), ('s2', 'a1', 'Session 2', 3, NULL);
      INSERT INTO solves (id, session_id, scramble, raw_ms, category, puzzle, created_at, updated_at)
      VALUES
        ('x1', 's1', 'R', 10000, 'speedsolve', '3x3', 10, 10),
        ('x2', 's1', 'U', 12000, 'one-hand', '2x2', 20, 20),
        ('x3', 's2', 'U', 15000, 'blindfolded', '4x4', 30, 30);
    `);
    legacy.close();

    const db = new QbikDb(path);
    try {
      expect(db.getSession("s1")).toMatchObject({ category: "one-hand", puzzle: "2x2" });
      expect(db.getSession("s2")).toMatchObject({ category: "blindfolded", puzzle: "4x4" });
    } finally {
      db.close();
    }
  });
});
