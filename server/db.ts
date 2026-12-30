import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  AverageType,
  CurrentSessionDto,
  FaceName,
  MeDto,
  Penalty,
  PersonalBestDto,
  Puzzle,
  SavedExampleDto,
  SessionCategorySummaryDto,
  SessionStatus,
  SessionSummaryDto,
  SolveCategory,
  SolveDto,
  TimerSettingsDto,
} from "../shared/types";
import { faceletStringToFacelets } from "../shared/cube";
import { bestTrimmedAverage, computeStats } from "../shared/stats";
import { DEFAULT_CATEGORY, DEFAULT_PUZZLE, PUZZLES, SOLVE_CATEGORIES } from "../shared/events";
import {
  DEFAULT_BLD_SETTINGS,
  validateBldSettings,
  type BldEdgeRead,
  type BldSettings,
} from "../shared/bld";

export const GUEST_TTL_MS = 4 * 60 * 60 * 1000;
export const USER_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface AccountRow {
  id: string;
  kind: "user" | "guest";
  username: string | null;
  username_norm: string | null;
  password_hash: string | null;
  created_at: number;
  last_seen_at: number;
  expires_at: number | null;
}

export interface LoginTokenRow {
  id: string;
  account_id: string;
  token_hash: string;
  created_at: number;
  last_seen_at: number;
  expires_at: number;
}

export interface SessionRow {
  id: string;
  account_id: string;
  name: string;
  category: SolveCategory;
  puzzle: Puzzle;
  status: SessionStatus;
  average_type: AverageType;
  cube_name: string | null;
  started_at: number;
  ended_at: number | null;
}

export interface SolveRow {
  id: string;
  session_id: string;
  scramble: string;
  raw_ms: number;
  penalty: Penalty;
  category: SolveCategory;
  puzzle: Puzzle;
  created_at: number;
  updated_at: number;
}

interface PersonalBestRow {
  category: SolveCategory;
  puzzle: Puzzle;
  solve_count: number;
  dnf_count: number;
  best_ms: number | null;
  mean_ms: number | null;
}

interface SessionSummaryRow {
  id: string;
  name: string;
  category: SolveCategory;
  puzzle: Puzzle;
  status: SessionStatus;
  average_type: AverageType;
  cube_name: string | null;
  started_at: number;
  ended_at: number | null;
  solve_count: number;
  dnf_count: number;
  best_ms: number | null;
  mean_ms: number | null;
}

interface SavedExampleRow {
  id: string;
  account_id: string;
  name: string;
  scramble: string;
  solution: string;
  facelets: string;
  created_at: number;
}

interface CountRow {
  count: number;
}

interface BldSettingsRow {
  account_id: string;
  front: string;
  top: string;
  edge_read: string;
  parity_enabled: number;
  edge_labels: string;
  corner_labels: string;
  updated_at: number;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('user', 'guest')),
  username TEXT,
  username_norm TEXT,
  password_hash TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_username
  ON accounts(username_norm)
  WHERE kind = 'user';

CREATE TABLE IF NOT EXISTS login_tokens (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_login_tokens_account
  ON login_tokens(account_id);

CREATE TABLE IF NOT EXISTS solve_sessions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'random',
  puzzle TEXT NOT NULL DEFAULT '3x3',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'ended')),
  average_type TEXT NOT NULL DEFAULT 'ao5' CHECK (average_type IN ('ao5', 'ao12')),
  cube_name TEXT,
  started_at INTEGER NOT NULL,
  ended_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_solve_sessions_account
  ON solve_sessions(account_id, ended_at, started_at);

CREATE TABLE IF NOT EXISTS solves (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES solve_sessions(id) ON DELETE CASCADE,
  scramble TEXT NOT NULL,
  raw_ms INTEGER NOT NULL,
  penalty TEXT NOT NULL DEFAULT 'none' CHECK (penalty IN ('none', 'plus2', 'dnf')),
  category TEXT NOT NULL DEFAULT 'random',
  puzzle TEXT NOT NULL DEFAULT '3x3',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_solves_session
  ON solves(session_id, created_at);

CREATE TABLE IF NOT EXISTS saved_examples (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  scramble TEXT NOT NULL,
  solution TEXT NOT NULL,
  facelets TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_saved_examples_account
  ON saved_examples(account_id, created_at);

CREATE TABLE IF NOT EXISTS bld_settings (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  front TEXT NOT NULL,
  top TEXT NOT NULL,
  edge_read TEXT NOT NULL CHECK (edge_read IN ('top', 'side')),
  parity_enabled INTEGER NOT NULL,
  edge_labels TEXT NOT NULL,
  corner_labels TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS timer_settings (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  inspection_enabled INTEGER NOT NULL,
  hide_timer INTEGER NOT NULL,
  animations_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_migrations (
  version TEXT PRIMARY KEY,
  applied_at INTEGER NOT NULL
);
`;

function toSolveDto(row: SolveRow): SolveDto {
  return {
    id: row.id,
    sessionId: row.session_id,
    scramble: row.scramble,
    rawMs: row.raw_ms,
    penalty: row.penalty,
    category: row.category,
    puzzle: row.puzzle,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class QbikDb {
  readonly db: DatabaseSync;

  constructor(path: string) {
    if (path !== ":memory:") {
      mkdirSync(dirname(path), { recursive: true });
    }
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL");
    this.db.exec("PRAGMA foreign_keys = ON");
    this.db.exec("PRAGMA busy_timeout = 5000");
    this.db.exec(SCHEMA);
    this.migrateSolveTags();
    this.migrateSessionTags();
    this.migrateSessionLifecycle();
    this.migrateSessionAverageType();
    this.migrateSessionCubeName();
    this.migrateTimerSettings();
    this.db.exec(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_solve_sessions_one_active ON solve_sessions(account_id) WHERE status = 'active'",
    );
  }

  private migrateSolveTags(): void {
    const columns = this.db.prepare("PRAGMA table_info(solves)").all() as { name: string }[];
    if (!columns.some((column) => column.name === "category")) {
      this.db.exec("ALTER TABLE solves ADD COLUMN category TEXT NOT NULL DEFAULT 'random'");
    }
    if (!columns.some((column) => column.name === "puzzle")) {
      this.db.exec("ALTER TABLE solves ADD COLUMN puzzle TEXT NOT NULL DEFAULT '3x3'");
    }
  }

  private migrateSessionCubeName(): void {
    const columns = this.db.prepare("PRAGMA table_info(solve_sessions)").all() as { name: string }[];
    if (!columns.some((column) => column.name === "cube_name")) {
      this.db.exec("ALTER TABLE solve_sessions ADD COLUMN cube_name TEXT");
    }
  }

  private migrateTimerSettings(): void {
    const columns = this.db.prepare("PRAGMA table_info(timer_settings)").all() as { name: string }[];
    if (!columns.some((column) => column.name === "animations_enabled")) {
      this.db.exec(
        "ALTER TABLE timer_settings ADD COLUMN animations_enabled INTEGER NOT NULL DEFAULT 1",
      );
    }
  }

  private migrateSessionTags(): void {
    const columns = this.db.prepare("PRAGMA table_info(solve_sessions)").all() as { name: string }[];
    let added = false;
    if (!columns.some((column) => column.name === "category")) {
      this.db.exec("ALTER TABLE solve_sessions ADD COLUMN category TEXT NOT NULL DEFAULT 'random'");
      added = true;
    }
    if (!columns.some((column) => column.name === "puzzle")) {
      this.db.exec("ALTER TABLE solve_sessions ADD COLUMN puzzle TEXT NOT NULL DEFAULT '3x3'");
      added = true;
    }
    if (added) {
      // Legacy sessions could mix categories and cubes. Tag them with their latest solve.
      this.db.exec(`
        UPDATE solve_sessions
        SET category = COALESCE(
              (SELECT s.category FROM solves s
               WHERE s.session_id = solve_sessions.id
               ORDER BY s.created_at DESC, s.rowid DESC LIMIT 1),
              category
            ),
            puzzle = COALESCE(
              (SELECT s.puzzle FROM solves s
               WHERE s.session_id = solve_sessions.id
               ORDER BY s.created_at DESC, s.rowid DESC LIMIT 1),
              puzzle
            )
      `);
    }
  }

  private migrateSessionAverageType(): void {
    const columns = this.db.prepare("PRAGMA table_info(solve_sessions)").all() as { name: string }[];
    if (!columns.some((column) => column.name === "average_type")) {
      this.db.exec("ALTER TABLE solve_sessions ADD COLUMN average_type TEXT NOT NULL DEFAULT 'ao5'");
    }
  }

  private migrateSessionLifecycle(): void {
    const columns = this.db.prepare("PRAGMA table_info(solve_sessions)").all() as { name: string }[];
    if (columns.some((column) => column.name === "status")) return;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.exec(
        "ALTER TABLE solve_sessions ADD COLUMN status TEXT NOT NULL DEFAULT 'paused'",
      );
      this.db.exec(
        "UPDATE solve_sessions SET status = CASE WHEN ended_at IS NULL THEN 'active' ELSE 'ended' END",
      );
      const alreadyApplied = this.db
        .prepare("SELECT 1 FROM app_migrations WHERE version = ?")
        .get("delete-unfinished-sessions-v1");
      if (!alreadyApplied) {
        // The user explicitly chose to discard unfinished sessions during this one-time upgrade.
        this.db.prepare("DELETE FROM solve_sessions WHERE status = 'active'").run();
        this.db
          .prepare("INSERT INTO app_migrations (version, applied_at) VALUES (?, ?)")
          .run("delete-unfinished-sessions-v1", Date.now());
      }
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  close(): void {
    this.db.close();
  }

  private count(sql: string, ...params: (string | number)[]): number {
    const row = this.db.prepare(sql).get(...params) as CountRow | undefined;
    return row?.count ?? 0;
  }

  // --- accounts -----------------------------------------------------------------

  createAccount(params: {
    kind: "user" | "guest";
    username?: string | null;
    usernameNorm?: string | null;
    passwordHash?: string | null;
    now: number;
  }): AccountRow {
    const id = crypto.randomUUID();
    const expiresAt = params.kind === "guest" ? params.now + GUEST_TTL_MS : null;
    this.db
      .prepare(
        `INSERT INTO accounts
          (id, kind, username, username_norm, password_hash, created_at, last_seen_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        params.kind,
        params.username ?? null,
        params.usernameNorm ?? null,
        params.passwordHash ?? null,
        params.now,
        params.now,
        expiresAt,
      );
    return this.getAccount(id)!;
  }

  promoteGuest(accountId: string, username: string, usernameNorm: string, passwordHash: string): void {
    this.db
      .prepare(
        `UPDATE accounts
         SET kind = 'user', username = ?, username_norm = ?, password_hash = ?, expires_at = NULL
         WHERE id = ? AND kind = 'guest'`,
      )
      .run(username, usernameNorm, passwordHash, accountId);
  }

  getAccount(id: string): AccountRow | null {
    return (this.db.prepare("SELECT * FROM accounts WHERE id = ?").get(id) as AccountRow | undefined) ?? null;
  }

  findUserByUsernameNorm(usernameNorm: string): AccountRow | null {
    return (
      (this.db
        .prepare("SELECT * FROM accounts WHERE kind = 'user' AND username_norm = ?")
        .get(usernameNorm) as AccountRow | undefined) ?? null
    );
  }

  touchAccount(account: AccountRow, now: number): AccountRow {
    const expiresAt = account.kind === "guest" ? now + GUEST_TTL_MS : null;
    this.db
      .prepare("UPDATE accounts SET last_seen_at = ?, expires_at = ? WHERE id = ?")
      .run(now, expiresAt, account.id);
    return { ...account, last_seen_at: now, expires_at: expiresAt };
  }

  deleteAccount(accountId: string): void {
    this.db.prepare("DELETE FROM accounts WHERE id = ?").run(accountId);
  }

  setPasswordHash(accountId: string, passwordHash: string): boolean {
    const result = this.db
      .prepare("UPDATE accounts SET password_hash = ? WHERE id = ? AND kind = 'user'")
      .run(passwordHash, accountId);
    return Number(result.changes) === 1;
  }

  deleteExpiredGuests(now: number): number {
    const result = this.db
      .prepare("DELETE FROM accounts WHERE kind = 'guest' AND last_seen_at <= ?")
      .run(now - GUEST_TTL_MS);
    return Number(result.changes);
  }

  // --- login tokens -------------------------------------------------------------

  createLoginToken(accountId: string, tokenHash: string, now: number): LoginTokenRow {
    const id = crypto.randomUUID();
    const expiresAt = now + USER_TOKEN_TTL_MS;
    this.db
      .prepare(
        `INSERT INTO login_tokens
          (id, account_id, token_hash, created_at, last_seen_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(id, accountId, tokenHash, now, now, expiresAt);
    return { id, account_id: accountId, token_hash: tokenHash, created_at: now, last_seen_at: now, expires_at: expiresAt };
  }

  findTokenByHash(tokenHash: string): (LoginTokenRow & { account: AccountRow }) | null {
    const token = this.db
      .prepare("SELECT * FROM login_tokens WHERE token_hash = ?")
      .get(tokenHash) as LoginTokenRow | undefined;
    if (!token) return null;
    const account = this.getAccount(token.account_id);
    if (!account) return null;
    return { ...token, account };
  }

  touchToken(tokenId: string, now: number): void {
    this.db.prepare("UPDATE login_tokens SET last_seen_at = ? WHERE id = ?").run(now, tokenId);
  }

  deleteToken(tokenId: string): void {
    this.db.prepare("DELETE FROM login_tokens WHERE id = ?").run(tokenId);
  }

  deleteTokensForAccount(accountId: string): void {
    this.db.prepare("DELETE FROM login_tokens WHERE account_id = ?").run(accountId);
  }

  deleteExpiredTokens(now: number): number {
    const result = this.db.prepare("DELETE FROM login_tokens WHERE expires_at <= ?").run(now);
    return Number(result.changes);
  }

  // --- sessions -----------------------------------------------------------------

  getSession(id: string): SessionRow | null {
    return (
      (this.db.prepare("SELECT * FROM solve_sessions WHERE id = ?").get(id) as SessionRow | undefined) ?? null
    );
  }

  getActiveSession(accountId: string): SessionRow | null {
    return (
      (this.db
        .prepare(
          `SELECT * FROM solve_sessions
           WHERE account_id = ? AND status = 'active'
           ORDER BY started_at DESC LIMIT 1`,
        )
        .get(accountId) as SessionRow | undefined) ?? null
    );
  }

  getSessionForAccount(sessionId: string, accountId: string): SessionRow | null {
    return (
      (this.db
        .prepare("SELECT * FROM solve_sessions WHERE id = ? AND account_id = ?")
        .get(sessionId, accountId) as SessionRow | undefined) ?? null
    );
  }

  startSession(
    accountId: string,
    now: number,
    category: SolveCategory = DEFAULT_CATEGORY,
    puzzle: Puzzle = DEFAULT_PUZZLE,
    averageType: AverageType = "ao5",
  ): SessionRow {
    const current = this.getActiveSession(accountId);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      if (current) {
        const solveCount = this.count(
          "SELECT COUNT(*) AS count FROM solves WHERE session_id = ?",
          current.id,
        );
        if (solveCount === 0) {
          this.db
            .prepare(
              "UPDATE solve_sessions SET category = ?, puzzle = ?, average_type = ? WHERE id = ?",
            )
            .run(category, puzzle, averageType, current.id);
          this.db.exec("COMMIT");
          return this.getSession(current.id)!;
        }
        this.db
          .prepare("UPDATE solve_sessions SET status = 'paused' WHERE id = ?")
          .run(current.id);
      }
      const sessionCount = this.count(
        "SELECT COUNT(*) AS count FROM solve_sessions WHERE account_id = ?",
        accountId,
      );
      const newId = crypto.randomUUID();
      this.db
        .prepare(
          `INSERT INTO solve_sessions
            (id, account_id, name, category, puzzle, status, average_type, started_at, ended_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?, NULL)`,
        )
        .run(
          newId,
          accountId,
          `Session ${sessionCount + 1}`,
          category,
          puzzle,
          averageType,
          now,
        );
      this.db.exec("COMMIT");
      return this.getSession(newId)!;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  endActiveSession(accountId: string, now: number): SessionRow | null {
    const active = this.getActiveSession(accountId);
    if (!active) return null;
    this.db
      .prepare("UPDATE solve_sessions SET status = 'ended', ended_at = ? WHERE id = ?")
      .run(now, active.id);
    return this.getSession(active.id);
  }

  continueSession(accountId: string, sessionId: string): SessionRow | null {
    const target = this.getSessionForAccount(sessionId, accountId);
    if (!target || target.status !== "paused") return null;
    const active = this.getActiveSession(accountId);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      if (active && active.id !== target.id) {
        const count = this.count(
          "SELECT COUNT(*) AS count FROM solves WHERE session_id = ?",
          active.id,
        );
        if (count === 0) {
          this.db.prepare("DELETE FROM solve_sessions WHERE id = ?").run(active.id);
        } else {
          this.db
            .prepare("UPDATE solve_sessions SET status = 'paused' WHERE id = ?")
            .run(active.id);
        }
      }
      this.db
        .prepare("UPDATE solve_sessions SET status = 'active', ended_at = NULL WHERE id = ?")
        .run(target.id);
      this.db.exec("COMMIT");
      return this.getSession(target.id)!;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  importGuestSessions(guestId: string, userId: string): void {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db
        .prepare(
          "UPDATE solve_sessions SET status = 'paused' WHERE account_id = ? AND status = 'active'",
        )
        .run(guestId);
      this.db
        .prepare("UPDATE solve_sessions SET account_id = ?, name = 'Guest · ' || name WHERE account_id = ?")
        .run(userId, guestId);
      this.db.prepare("DELETE FROM accounts WHERE id = ?").run(guestId);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  currentSessionDto(session: SessionRow): CurrentSessionDto {
    return {
      id: session.id,
      name: session.name,
      category: session.category,
      puzzle: session.puzzle,
      status: session.status,
      averageType: session.average_type,
      startedAt: session.started_at,
      endedAt: session.ended_at,
      solveCount: this.count("SELECT COUNT(*) AS count FROM solves WHERE session_id = ?", session.id),
    };
  }

  listCubeNames(accountId: string): string[] {
    const rows = this.db
      .prepare(
        `SELECT DISTINCT cube_name FROM solve_sessions
         WHERE account_id = ? AND cube_name IS NOT NULL AND cube_name <> ''
         ORDER BY cube_name COLLATE NOCASE ASC`,
      )
      .all(accountId) as { cube_name: string }[];
    return rows.map((row) => row.cube_name);
  }

  setSessionCubeName(sessionId: string, accountId: string, cubeName: string | null): boolean {
    const result = this.db
      .prepare(
        `UPDATE solve_sessions SET cube_name = ?
         WHERE id = ? AND account_id = ? AND status = 'ended'`,
      )
      .run(cubeName, sessionId, accountId);
    return Number(result.changes) === 1;
  }

  solveBelongsToActiveSession(solveId: string, accountId: string): boolean {
    return this.solveSessionStatus(solveId, accountId) === "active";
  }

  solveSessionStatus(solveId: string, accountId: string): SessionStatus | null {
    const row = this.db
      .prepare(
        `SELECT ss.status AS status FROM solves s
         JOIN solve_sessions ss ON ss.id = s.session_id
         WHERE s.id = ? AND ss.account_id = ?`,
      )
      .get(solveId, accountId) as { status: SessionStatus } | undefined;
    return row?.status ?? null;
  }

  listSessionSummaries(accountId: string): SessionSummaryDto[] {
    const rows = this.db
      .prepare(
        `SELECT
           ss.id,
           ss.name,
           ss.category,
           ss.puzzle,
           ss.status,
           ss.average_type,
           ss.cube_name,
           ss.started_at,
           ss.ended_at,
           COUNT(s.id) AS solve_count,
           SUM(CASE WHEN s.penalty = 'dnf' THEN 1 ELSE 0 END) AS dnf_count,
           MIN(CASE WHEN s.penalty != 'dnf'
             THEN s.raw_ms + CASE WHEN s.penalty = 'plus2' THEN 2000 ELSE 0 END
             ELSE NULL END) AS best_ms,
           AVG(CASE WHEN s.penalty != 'dnf'
             THEN s.raw_ms + CASE WHEN s.penalty = 'plus2' THEN 2000 ELSE 0 END
             ELSE NULL END) AS mean_ms
         FROM solve_sessions ss
         LEFT JOIN solves s ON s.session_id = ss.id
         WHERE ss.account_id = ?
         GROUP BY ss.id
         ORDER BY ss.started_at DESC, ss.rowid DESC`,
      )
      .all(accountId) as unknown as SessionSummaryRow[];

    const solveRows = this.db
      .prepare(
        `SELECT s.* FROM solves s
         JOIN solve_sessions ss ON ss.id = s.session_id
         WHERE ss.account_id = ?
         ORDER BY s.created_at ASC, s.rowid ASC`,
      )
      .all(accountId) as unknown as SolveRow[];

    const solvesBySession = new Map<string, SolveDto[]>();
    for (const row of solveRows) {
      const solve = toSolveDto(row);
      const list = solvesBySession.get(solve.sessionId) ?? [];
      list.push(solve);
      solvesBySession.set(solve.sessionId, list);
    }

    const categoryOrder = new Map(SOLVE_CATEGORIES.map((category, index) => [category, index]));
    const puzzleOrder = new Map(PUZZLES.map((puzzle, index) => [puzzle, index]));

    const categoriesFor = (sessionId: string): SessionCategorySummaryDto[] => {
      const groups = new Map<string, SolveDto[]>();
      for (const solve of solvesBySession.get(sessionId) ?? []) {
        const key = `${solve.category}|${solve.puzzle}`;
        const group = groups.get(key) ?? [];
        group.push(solve);
        groups.set(key, group);
      }
      return [...groups.values()]
        .map((group) => {
          const first = group[0]!;
          const stats = computeStats(group);
          return {
            category: first.category,
            puzzle: first.puzzle,
            solveCount: group.length,
            dnfCount: stats.dnfCount,
            bestMs: typeof stats.best === "number" ? stats.best : null,
            bestAo5: stats.bestAo5,
            bestAo12: stats.bestAo12,
            meanMs: typeof stats.mean === "number" ? stats.mean : null,
          };
        })
        .sort(
          (a, b) =>
            (categoryOrder.get(a.category) ?? 99) - (categoryOrder.get(b.category) ?? 99) ||
            (puzzleOrder.get(a.puzzle) ?? 99) - (puzzleOrder.get(b.puzzle) ?? 99),
        );
    };

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      puzzle: row.puzzle,
      status: row.status,
      averageType: row.average_type,
      cubeName: row.cube_name,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      solveCount: Number(row.solve_count ?? 0),
      dnfCount: Number(row.dnf_count ?? 0),
      bestMs: row.best_ms === null ? null : Number(row.best_ms),
      meanMs: row.mean_ms === null ? null : Number(row.mean_ms),
      isActive: row.status === "active",
      categories: categoriesFor(row.id),
    }));
  }

  listPersonalBests(accountId: string): PersonalBestDto[] {
    const rows = this.db
      .prepare(
        `SELECT
           s.category,
           s.puzzle,
           COUNT(*) AS solve_count,
           SUM(CASE WHEN s.penalty = 'dnf' THEN 1 ELSE 0 END) AS dnf_count,
           MIN(CASE WHEN s.penalty != 'dnf'
             THEN s.raw_ms + CASE WHEN s.penalty = 'plus2' THEN 2000 ELSE 0 END
             ELSE NULL END) AS best_ms,
           AVG(CASE WHEN s.penalty != 'dnf'
             THEN s.raw_ms + CASE WHEN s.penalty = 'plus2' THEN 2000 ELSE 0 END
             ELSE NULL END) AS mean_ms
         FROM solves s
         JOIN solve_sessions ss ON ss.id = s.session_id
         WHERE ss.account_id = ?
         GROUP BY s.category, s.puzzle`,
      )
      .all(accountId) as unknown as PersonalBestRow[];

    const solveRows = this.db
      .prepare(
        `SELECT s.* FROM solves s
         JOIN solve_sessions ss ON ss.id = s.session_id
         WHERE ss.account_id = ?
         ORDER BY s.created_at ASC, s.rowid ASC`,
      )
      .all(accountId) as unknown as SolveRow[];
    const byEventSession = new Map<string, Map<string, SolveDto[]>>();
    for (const solveRow of solveRows) {
      const solve = toSolveDto(solveRow);
      const eventKey = `${solve.category}|${solve.puzzle}`;
      const sessions = byEventSession.get(eventKey) ?? new Map<string, SolveDto[]>();
      const list = sessions.get(solve.sessionId) ?? [];
      list.push(solve);
      sessions.set(solve.sessionId, list);
      byEventSession.set(eventKey, sessions);
    }
    const bestAcrossSessions = (
      eventKey: string,
      windowSize: 5 | 12,
    ): PersonalBestDto["bestAo5"] => {
      let best: number | null = null;
      let sawDnf = false;
      for (const group of byEventSession.get(eventKey)?.values() ?? []) {
        const value = bestTrimmedAverage(group, windowSize);
        if (typeof value === "number") {
          if (best === null || value < best) best = value;
        } else if (value === "dnf") {
          sawDnf = true;
        }
      }
      return best ?? (sawDnf ? "dnf" : null);
    };

    const categoryOrder = new Map(SOLVE_CATEGORIES.map((category, index) => [category, index]));
    const puzzleOrder = new Map(PUZZLES.map((puzzle, index) => [puzzle, index]));
    return rows
      .map((row) => {
        const eventKey = `${row.category}|${row.puzzle}`;
        return {
          category: row.category,
          puzzle: row.puzzle,
          solveCount: Number(row.solve_count ?? 0),
          dnfCount: Number(row.dnf_count ?? 0),
          bestMs: row.best_ms === null ? null : Number(row.best_ms),
          meanMs: row.mean_ms === null ? null : Number(row.mean_ms),
          bestAo5: bestAcrossSessions(eventKey, 5),
          bestAo12: bestAcrossSessions(eventKey, 12),
        };
      })
      .sort(
        (a, b) =>
          (categoryOrder.get(a.category) ?? 99) - (categoryOrder.get(b.category) ?? 99) ||
          (puzzleOrder.get(a.puzzle) ?? 99) - (puzzleOrder.get(b.puzzle) ?? 99),
      );
  }

  // --- solves -------------------------------------------------------------------

  listSolves(sessionId: string): SolveDto[] {
    const rows = this.db
      .prepare("SELECT * FROM solves WHERE session_id = ? ORDER BY created_at ASC, rowid ASC")
      .all(sessionId) as unknown as SolveRow[];
    return rows.map(toSolveDto);
  }

  createSolve(
    sessionId: string,
    scramble: string,
    rawMs: number,
    category: SolveCategory,
    puzzle: Puzzle,
    now: number,
    penalty: Penalty = "none",
  ): SolveDto {
    const id = crypto.randomUUID();
    this.db
      .prepare(
        `INSERT INTO solves
          (id, session_id, scramble, raw_ms, penalty, category, puzzle, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, sessionId, scramble, rawMs, penalty, category, puzzle, now, now);
    return toSolveDto(
      this.db.prepare("SELECT * FROM solves WHERE id = ?").get(id) as unknown as SolveRow,
    );
  }

  findSolveForAccount(solveId: string, accountId: string): SolveRow | null {
    return (
      (this.db
        .prepare(
          `SELECT s.* FROM solves s
           JOIN solve_sessions ss ON ss.id = s.session_id
           WHERE s.id = ? AND ss.account_id = ?`,
        )
        .get(solveId, accountId) as SolveRow | undefined) ?? null
    );
  }

  updateSolvePenalty(solveId: string, accountId: string, penalty: Penalty, now: number): SolveDto | null {
    const existing = this.findSolveForAccount(solveId, accountId);
    if (!existing) return null;
    this.db
      .prepare("UPDATE solves SET penalty = ?, updated_at = ? WHERE id = ?")
      .run(penalty, now, solveId);
    return toSolveDto(
      this.db.prepare("SELECT * FROM solves WHERE id = ?").get(solveId) as unknown as SolveRow,
    );
  }

  deleteSolve(solveId: string, accountId: string): boolean {
    const existing = this.findSolveForAccount(solveId, accountId);
    if (!existing) return false;
    this.db.prepare("DELETE FROM solves WHERE id = ?").run(solveId);
    return true;
  }

  // --- saved examples ----------------------------------------------------------

  listExamples(accountId: string): SavedExampleDto[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM saved_examples
         WHERE account_id = ?
         ORDER BY created_at DESC, rowid DESC
         LIMIT 200`,
      )
      .all(accountId) as unknown as SavedExampleRow[];
    return rows.map(toExampleDto);
  }

  createExample(
    accountId: string,
    input: {
      name: string;
      scramble: string;
      solution: string;
      facelets: string;
      now: number;
    },
  ): SavedExampleDto {
    const id = crypto.randomUUID();
    this.db
      .prepare(
        `INSERT INTO saved_examples
          (id, account_id, name, scramble, solution, facelets, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, accountId, input.name, input.scramble, input.solution, input.facelets, input.now);
    return toExampleDto(
      this.db.prepare("SELECT * FROM saved_examples WHERE id = ?").get(id) as unknown as SavedExampleRow,
    );
  }

  deleteExample(id: string, accountId: string): boolean {
    const result = this.db
      .prepare("DELETE FROM saved_examples WHERE id = ? AND account_id = ?")
      .run(id, accountId);
    return Number(result.changes) === 1;
  }

  // --- blindfolded settings ----------------------------------------------------

  getBldSettings(accountId: string): BldSettings {
    const row = this.db
      .prepare("SELECT * FROM bld_settings WHERE account_id = ?")
      .get(accountId) as BldSettingsRow | undefined;
    if (!row) return { ...DEFAULT_BLD_SETTINGS };
    const settings: BldSettings = {
      front: row.front as FaceName,
      top: row.top as FaceName,
      edgeRead: row.edge_read as BldEdgeRead,
      parityEnabled: row.parity_enabled === 1,
      edgeLabels: row.edge_labels,
      cornerLabels: row.corner_labels,
    };
    return validateBldSettings(settings) ? { ...DEFAULT_BLD_SETTINGS } : settings;
  }

  getTimerSettings(accountId: string): TimerSettingsDto {
    const row = this.db
      .prepare("SELECT * FROM timer_settings WHERE account_id = ?")
      .get(accountId) as
      | { inspection_enabled: number; hide_timer: number; animations_enabled: number }
      | undefined;
    if (!row) return { inspectionEnabled: true, hideTimer: false, animationsEnabled: true };
    return {
      inspectionEnabled: row.inspection_enabled === 1,
      hideTimer: row.hide_timer === 1,
      animationsEnabled: row.animations_enabled === 1,
    };
  }

  saveTimerSettings(
    accountId: string,
    settings: TimerSettingsDto,
    now: number,
  ): TimerSettingsDto {
    this.db
      .prepare(
        `INSERT INTO timer_settings
          (account_id, inspection_enabled, hide_timer, animations_enabled, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(account_id) DO UPDATE SET
           inspection_enabled = excluded.inspection_enabled,
           hide_timer = excluded.hide_timer,
           animations_enabled = excluded.animations_enabled,
           updated_at = excluded.updated_at`,
      )
      .run(
        accountId,
        settings.inspectionEnabled ? 1 : 0,
        settings.hideTimer ? 1 : 0,
        settings.animationsEnabled ? 1 : 0,
        now,
      );
    return this.getTimerSettings(accountId);
  }

  saveBldSettings(accountId: string, settings: BldSettings, now: number): BldSettings {
    this.db
      .prepare(
        `INSERT INTO bld_settings
          (account_id, front, top, edge_read, parity_enabled, edge_labels, corner_labels, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(account_id) DO UPDATE SET
           front = excluded.front,
           top = excluded.top,
           edge_read = excluded.edge_read,
           parity_enabled = excluded.parity_enabled,
           edge_labels = excluded.edge_labels,
           corner_labels = excluded.corner_labels,
           updated_at = excluded.updated_at`,
      )
      .run(
        accountId,
        settings.front,
        settings.top,
        settings.edgeRead,
        settings.parityEnabled ? 1 : 0,
        settings.edgeLabels,
        settings.cornerLabels,
        now,
      );
    return this.getBldSettings(accountId);
  }

  deleteExpiredData(now: number): void {
    this.deleteExpiredGuests(now);
    this.deleteExpiredTokens(now);
  }
}

function toExampleDto(row: SavedExampleRow): SavedExampleDto {
  return {
    id: row.id,
    name: row.name,
    scramble: row.scramble,
    solution: row.solution,
    facelets: faceletStringToFacelets(row.facelets),
    createdAt: row.created_at,
  };
}

export function toMeDto(account: AccountRow): MeDto {
  return {
    id: account.id,
    kind: account.kind,
    username: account.username,
    createdAt: account.created_at,
    expiresAt: account.kind === "guest" ? account.expires_at : null,
  };
}
