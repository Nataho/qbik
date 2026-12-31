import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { join } from "node:path";
import {
  GUEST_TTL_MS,
  QbikDb,
  toMeDto,
  type AccountRow,
  type LoginTokenRow,
} from "./db";
import {
  hashPassword,
  hashToken,
  newLoginToken,
  normalizeUsername,
  validatePassword,
  validateUsername,
  verifyPassword,
} from "./auth";
import { RateLimiter } from "./rate-limit";
import { PadRoomManager } from "./padRooms";
import { ScrambleService } from "./scramble";
import type { PadSide } from "../shared/pad";
import {
  applyScramble,
  faceletsToFaceletString,
  FACE_KEYS,
  normalizeScramble,
  validateFaceletString,
} from "../shared/cube";
import {
  evaluateBld,
  validateBldSettings,
  type BldEdgeRead,
  type BldMode,
  type BldSettings,
} from "../shared/bld";
import {
  DEFAULT_CATEGORY,
  DEFAULT_PUZZLE,
  isAverageType,
  isPuzzle,
  isSolveCategory,
} from "../shared/events";
import type {
  AuthResponseDto,
  BootstrapDto,
  FaceName,
  Penalty,
  Puzzle,
  ScrambleDto,
  TimerSettingsDto,
} from "../shared/types";

const COOKIE_NAME = "qbik_session";
const SESSION_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;
const PENALTIES = new Set<Penalty>(["none", "plus2", "dnf"]);
const BLD_MODES = new Set<BldMode>(["full", "edges", "corners"]);
const BLD_EDGE_READS = new Set<BldEdgeRead>(["top", "side"]);
const FACE_NAMES = new Set<FaceName>(FACE_KEYS);

type AppBindings = {
  Variables: {
    account: AccountRow | null;
    token: LoginTokenRow | null;
  };
};

type AppEnv = {
  Variables: AppBindings["Variables"];
};

export interface ScrambleSource {
  take(puzzle: Puzzle): Promise<ScrambleDto>;
}

export interface CreateAppOptions {
  db: QbikDb;
  scrambles?: ScrambleSource;
  serveClient?: boolean;
  clientDir?: string;
  cookiePath?: string;
  scriptHashes?: string[];
  padRooms?: PadRoomManager;
  now?: () => number;
}

class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function requireAccount(c: Context<AppEnv>): AccountRow {
  const account = c.get("account");
  if (!account) throw new ApiError(401, "Sign in required.");
  return account;
}

function isSecureRequest(c: Context<AppEnv>): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  const forwarded = c.req.header("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwarded) return forwarded === "https";
  try {
    return new URL(c.req.url).protocol === "https:";
  } catch {
    return false;
  }
}

function setAuthCookie(c: Context<AppEnv>, token: string, cookiePath: string): void {
  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: isSecureRequest(c),
    path: cookiePath,
    maxAge: SESSION_COOKIE_MAX_AGE,
  });
}

function clearAuthCookie(c: Context<AppEnv>, cookiePath: string): void {
  deleteCookie(c, COOKIE_NAME, { path: cookiePath });
}

function clientIp(c: Context): string {
  const forwarded = c.req.header("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return c.req.header("x-real-ip")?.trim() || "local";
}

async function readJson(c: Context): Promise<Record<string, unknown> | null> {
  try {
    const value = await c.req.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function validateScramble(value: unknown): string {
  if (typeof value !== "string") throw new ApiError(400, "Scramble is required.");
  const scramble = value.trim();
  if (scramble.length < 1 || scramble.length > 1200) {
    throw new ApiError(400, "That scramble is not valid.");
  }
  return scramble;
}

function parseBldSettings(
  body: Record<string, unknown> | null,
  current: BldSettings,
): BldSettings {
  const next: BldSettings = { ...current };

  if (body?.front !== undefined) {
    if (typeof body.front !== "string" || !FACE_NAMES.has(body.front as FaceName)) {
      throw new ApiError(400, "Choose a valid front colour.");
    }
    next.front = body.front as FaceName;
  }
  if (body?.top !== undefined) {
    if (typeof body.top !== "string" || !FACE_NAMES.has(body.top as FaceName)) {
      throw new ApiError(400, "Choose a valid top colour.");
    }
    next.top = body.top as FaceName;
  }
  if (body?.edgeRead !== undefined) {
    if (typeof body.edgeRead !== "string" || !BLD_EDGE_READS.has(body.edgeRead as BldEdgeRead)) {
      throw new ApiError(400, "Edge reading must be top or side.");
    }
    next.edgeRead = body.edgeRead as BldEdgeRead;
  }
  if (body?.parityEnabled !== undefined) {
    if (typeof body.parityEnabled !== "boolean") {
      throw new ApiError(400, "Parity setting must be on or off.");
    }
    next.parityEnabled = body.parityEnabled;
  }
  if (body?.edgeLabels !== undefined) {
    if (typeof body.edgeLabels !== "string") {
      throw new ApiError(400, "Edge labels must be text.");
    }
    next.edgeLabels = body.edgeLabels.trim().toUpperCase();
  }
  if (body?.cornerLabels !== undefined) {
    if (typeof body.cornerLabels !== "string") {
      throw new ApiError(400, "Corner labels must be text.");
    }
    next.cornerLabels = body.cornerLabels.trim().toUpperCase();
  }

  const error = validateBldSettings(next);
  if (error) throw new ApiError(400, error);
  return next;
}

export function createApp(options: CreateAppOptions): Hono<AppEnv> {
  const { db, serveClient = false, clientDir } = options;
  const cookiePath = options.cookiePath || "/";
  const scrambles = options.scrambles ?? new ScrambleService();
  const clock = options.now ?? (() => Date.now());
  const rateLimiter = new RateLimiter();
  const padRooms = options.padRooms ?? new PadRoomManager();
  const app = new Hono<AppEnv>();
  const scriptHashes = options.scriptHashes ?? [];
  const scriptSrc = ["'self'", ...scriptHashes.map((hash) => `'sha256-${hash}'`)].join(" ");
  const contentSecurityPolicy = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data:",
    "connect-src 'self' ws: wss:",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  app.use("*", async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "strict-origin-when-cross-origin");
    c.header("X-Frame-Options", "DENY");
    c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    c.header("Content-Security-Policy", contentSecurityPolicy);
  });

  app.use("/api/*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    await next();
  });

  app.use("*", async (c, next) => {
    await next();
    if (c.res.headers.get("content-type")?.includes("text/html")) {
      c.header("Cache-Control", "no-cache, no-store, must-revalidate");
    }
  });

  app.use("/api/*", async (c, next) => {
    const rawToken = getCookie(c, COOKIE_NAME);
    if (!rawToken) {
      c.set("account", null);
      c.set("token", null);
      await next();
      return;
    }

    const now = clock();
    const tokenHash = hashToken(rawToken);
    const found = db.findTokenByHash(tokenHash);

    if (!found || found.expires_at <= now) {
      if (found) db.deleteToken(found.id);
      clearAuthCookie(c, cookiePath);
      c.set("account", null);
      c.set("token", null);
      await next();
      return;
    }

    if (
      found.account.kind === "guest" &&
      found.account.last_seen_at <= now - GUEST_TTL_MS
    ) {
      db.deleteAccount(found.account.id);
      clearAuthCookie(c, cookiePath);
      c.set("account", null);
      c.set("token", null);
      await next();
      return;
    }

    const account = db.touchAccount(found.account, now);
    db.touchToken(found.id, now);
    c.set("account", account);
    c.set("token", found);
    await next();
  });

  app.get("/api/health", (c) => c.json({ ok: true }));

  app.post("/api/auth/guest", (c) => {
    const current = c.get("account");
    if (current) return c.json({ me: toMeDto(current) });

    const now = clock();
    const account = db.createAccount({ kind: "guest", now });
    const token = newLoginToken();
    db.createLoginToken(account.id, hashToken(token), now);
    setAuthCookie(c, token, cookiePath);
    return c.json({ me: toMeDto(account) });
  });

  app.get("/api/auth/me", (c) => {
    const account = requireAccount(c);
    return c.json({ me: toMeDto(account) });
  });

  app.post("/api/auth/register", async (c) => {
    const body = await readJson(c);
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const usernameError = validateUsername(username);
    if (usernameError) throw new ApiError(400, usernameError);
    const passwordError = validatePassword(password);
    if (passwordError) throw new ApiError(400, passwordError);

    const usernameNorm = normalizeUsername(username);
    if (db.findUserByUsernameNorm(usernameNorm)) {
      throw new ApiError(409, "That username is already taken.");
    }

    const passwordHash = await hashPassword(password);
    const now = clock();
    const current = c.get("account");

    if (current?.kind === "user") {
      throw new ApiError(409, "You are already signed in.");
    }

    let account: AccountRow;
    if (current?.kind === "guest") {
      db.promoteGuest(current.id, username, usernameNorm, passwordHash);
      account = db.getAccount(current.id)!;
    } else {
      account = db.createAccount({
        kind: "user",
        username,
        usernameNorm,
        passwordHash,
        now,
      });
      const token = newLoginToken();
      db.createLoginToken(account.id, hashToken(token), now);
      setAuthCookie(c, token, cookiePath);
    }

    const response: AuthResponseDto = { me: toMeDto(account), importedGuestSolves: false };
    return c.json(response);
  });

  app.post("/api/auth/login", async (c) => {
    const body = await readJson(c);
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const importGuestSolves = body?.importGuestSolves === true;
    if (!username || !password) throw new ApiError(400, "Enter your username and password.");

    const usernameNorm = normalizeUsername(username);
    const rateKey = `login:${clientIp(c)}:${usernameNorm}`;
    if (!rateLimiter.hit(rateKey, 10, 15 * 60 * 1000, clock())) {
      throw new ApiError(429, "Too many attempts. Try again in a few minutes.");
    }

    const user = db.findUserByUsernameNorm(usernameNorm);
    if (!user || user.kind !== "user" || !user.password_hash) {
      throw new ApiError(401, "Incorrect username or password.");
    }
    if (!(await verifyPassword(password, user.password_hash))) {
      throw new ApiError(401, "Incorrect username or password.");
    }

    const now = clock();
    const current = c.get("account");
    const previousToken = c.get("token");
    let importedGuestSolves = false;

    if (current?.kind === "guest") {
      if (importGuestSolves) {
        const guestSolveCount = db
          .listSessionSummaries(current.id)
          .reduce((sum, session) => sum + session.solveCount, 0);
        if (guestSolveCount > 0) {
          db.importGuestSessions(current.id, user.id);
          importedGuestSolves = true;
        } else {
          db.deleteAccount(current.id);
        }
      } else {
        db.deleteAccount(current.id);
      }
    } else if (previousToken) {
      db.deleteToken(previousToken.id);
    }

    const token = newLoginToken();
    db.createLoginToken(user.id, hashToken(token), now);
    setAuthCookie(c, token, cookiePath);

    const response: AuthResponseDto = { me: toMeDto(user), importedGuestSolves };
    return c.json(response);
  });

  app.post("/api/auth/logout", (c) => {
    const token = c.get("token");
    if (token) db.deleteToken(token.id);
    clearAuthCookie(c, cookiePath);
    return c.json({ ok: true });
  });

  app.get("/api/bootstrap", (c) => {
    const account = requireAccount(c);
    const session = db.getActiveSession(account.id);
    const response: BootstrapDto = {
      me: toMeDto(account),
      currentSession: session ? db.currentSessionDto(session) : null,
      solves: session ? db.listSolves(session.id) : [],
    };
    return c.json(response);
  });

  app.get("/api/sessions", (c) => {
    const account = requireAccount(c);
    return c.json({ sessions: db.listSessionSummaries(account.id) });
  });

  app.get("/api/sessions/:id", (c) => {
    const account = requireAccount(c);
    const session = db.getSessionForAccount(c.req.param("id"), account.id);
    if (!session) throw new ApiError(404, "Session not found.");
    const summary = db.listSessionSummaries(account.id).find((item) => item.id === session.id);
    if (!summary) throw new ApiError(404, "Session not found.");
    return c.json({ session: summary, solves: db.listSolves(session.id) });
  });

  app.get("/api/sessions/:id/solves", (c) => {
    const account = requireAccount(c);
    const session = db.getSessionForAccount(c.req.param("id"), account.id);
    if (!session) throw new ApiError(404, "Session not found.");
    return c.json({ solves: db.listSolves(session.id) });
  });

  app.post("/api/sessions/reset", async (c) => {
    const account = requireAccount(c);
    const body = await readJson(c);
    const current = db.getActiveSession(account.id);
    const category = body?.category ?? current?.category ?? DEFAULT_CATEGORY;
    if (!isSolveCategory(category)) throw new ApiError(400, "Unknown solve category.");
    const puzzle = body?.puzzle ?? current?.puzzle ?? DEFAULT_PUZZLE;
    if (!isPuzzle(puzzle)) throw new ApiError(400, "Unknown puzzle.");
    const averageType = body?.averageType ?? current?.average_type ?? "ao5";
    if (!isAverageType(averageType)) throw new ApiError(400, "Unknown average type.");
    const session = db.startSession(account.id, clock(), category, puzzle, averageType);
    return c.json({
      currentSession: db.currentSessionDto(session),
      solves: db.listSolves(session.id),
    });
  });

  app.post("/api/sessions/end", (c) => {
    const account = requireAccount(c);
    const session = db.endActiveSession(account.id, clock());
    if (!session) throw new ApiError(409, "There is no active session to end.");
    const summary = db.listSessionSummaries(account.id).find((item) => item.id === session.id);
    if (!summary) throw new ApiError(404, "Session not found.");
    return c.json({ session: summary, solves: db.listSolves(session.id) });
  });

  app.get("/api/cubes", (c) => {
    const account = requireAccount(c);
    return c.json({ cubeNames: db.listCubeNames(account.id) });
  });

  app.patch("/api/sessions/:id/cube", async (c) => {
    const account = requireAccount(c);
    const session = db.getSessionForAccount(c.req.param("id"), account.id);
    if (!session) throw new ApiError(404, "Session not found.");
    if (session.status !== "ended") {
      throw new ApiError(409, "Cube can only be added after the session ends.");
    }
    const body = await readJson(c);
    if (typeof body?.cubeName !== "string") throw new ApiError(400, "Cube name is required.");
    const cubeName = body.cubeName.trim();
    if (cubeName.length > 60) throw new ApiError(400, "Cube name must be 60 characters or fewer.");
    if (!db.setSessionCubeName(session.id, account.id, cubeName || null)) {
      throw new ApiError(409, "Cube can only be added after the session ends.");
    }
    const summary = db.listSessionSummaries(account.id).find((item) => item.id === session.id);
    if (!summary) throw new ApiError(404, "Session not found.");
    return c.json({ session: summary, cubeNames: db.listCubeNames(account.id) });
  });

  app.post("/api/sessions/:id/continue", (c) => {
    const account = requireAccount(c);
    const session = db.continueSession(account.id, c.req.param("id"));
    if (!session) throw new ApiError(409, "That session is not available to continue.");
    return c.json({
      currentSession: db.currentSessionDto(session),
      solves: db.listSolves(session.id),
    });
  });

  app.post("/api/pads/rooms", (c) => {
    const account = requireAccount(c);
    return c.json(padRooms.createRoom(account.id, clock()));
  });

  app.post("/api/pads/join", async (c) => {
    const body = await readJson(c);
    const code = typeof body?.code === "string" ? body.code : "";
    const side = body?.side;
    if (side !== "left" && side !== "right") {
      throw new ApiError(400, "Choose left or right pad.");
    }
    if (!rateLimiter.hit(`pad-join:${clientIp(c)}`, 60, 60 * 1000, clock())) {
      throw new ApiError(429, "Too many join attempts. Try again in a minute.");
    }
    const joined = padRooms.join(code, side as PadSide, clock());
    if (!joined) throw new ApiError(404, "Room not found or expired.");
    return c.json(joined);
  });

  app.post("/api/pads/rooms/:id/close", (c) => {
    const account = requireAccount(c);
    if (!padRooms.closeRoom(c.req.param("id"), account.id)) {
      throw new ApiError(404, "Room not found.");
    }
    return c.json({ ok: true });
  });

  app.get("/api/scramble", async (c) => {
    requireAccount(c);
    const puzzle = c.req.query("puzzle") ?? DEFAULT_PUZZLE;
    if (!isPuzzle(puzzle)) throw new ApiError(400, "Unknown puzzle.");
    return c.json(await scrambles.take(puzzle));
  });

  app.get("/api/personal-bests", (c) => {
    const account = requireAccount(c);
    return c.json({ personalBests: db.listPersonalBests(account.id) });
  });

  app.get("/api/timer/settings", (c) => {
    const account = requireAccount(c);
    return c.json({ settings: db.getTimerSettings(account.id) });
  });

  app.put("/api/timer/settings", async (c) => {
    const account = requireAccount(c);
    const body = await readJson(c);
    const next: TimerSettingsDto = { ...db.getTimerSettings(account.id) };
    if (body?.inspectionEnabled !== undefined) {
      if (typeof body.inspectionEnabled !== "boolean") {
        throw new ApiError(400, "Inspection setting must be on or off.");
      }
      next.inspectionEnabled = body.inspectionEnabled;
    }
    if (body?.hideTimer !== undefined) {
      if (typeof body.hideTimer !== "boolean") {
        throw new ApiError(400, "Hide timer setting must be on or off.");
      }
      next.hideTimer = body.hideTimer;
    }
    if (body?.animationsEnabled !== undefined) {
      if (typeof body.animationsEnabled !== "boolean") {
        throw new ApiError(400, "Animations setting must be on or off.");
      }
      next.animationsEnabled = body.animationsEnabled;
    }
    return c.json({ settings: db.saveTimerSettings(account.id, next, clock()) });
  });

  app.post("/api/solves", async (c) => {
    const account = requireAccount(c);
    const body = await readJson(c);
    const scramble = validateScramble(body?.scramble);
    const rawMs = body?.rawMs;
    if (typeof rawMs !== "number" || !Number.isFinite(rawMs) || rawMs < 0 || rawMs > 60 * 60 * 1000) {
      throw new ApiError(400, "That solve time is not valid.");
    }
    const penalty = body?.penalty ?? "none";
    if (typeof penalty !== "string" || !PENALTIES.has(penalty as Penalty)) {
      throw new ApiError(400, "Unknown penalty.");
    }

    const session = db.getActiveSession(account.id);
    if (!session) throw new ApiError(409, "Start a new session or continue a paused one first.");
    const solve = db.createSolve(
      session.id,
      scramble,
      Math.round(rawMs),
      session.category,
      session.puzzle,
      clock(),
      penalty as Penalty,
    );
    return c.json({ solve });
  });

  app.patch("/api/solves/:id", async (c) => {
    const account = requireAccount(c);
    const body = await readJson(c);
    const penalty = body?.penalty;
    if (typeof penalty !== "string" || !PENALTIES.has(penalty as Penalty)) {
      throw new ApiError(400, "Unknown penalty.");
    }
    const solveStatus = db.solveSessionStatus(c.req.param("id"), account.id);
    if (solveStatus !== "active" && solveStatus !== "ended") {
      throw new ApiError(409, "Only solves in the active or an ended session can be changed.");
    }
    const solve = db.updateSolvePenalty(c.req.param("id"), account.id, penalty as Penalty, clock());
    if (!solve) throw new ApiError(404, "Solve not found.");
    return c.json({ solve });
  });

  app.delete("/api/solves/:id", (c) => {
    const account = requireAccount(c);
    if (!db.solveBelongsToActiveSession(c.req.param("id"), account.id)) {
      throw new ApiError(409, "Only solves in the active session can be deleted.");
    }
    const deleted = db.deleteSolve(c.req.param("id"), account.id);
    if (!deleted) throw new ApiError(404, "Solve not found.");
    return c.json({ ok: true });
  });

  app.get("/api/examples", (c) => {
    const account = requireAccount(c);
    return c.json({ examples: db.listExamples(account.id) });
  });

  app.post("/api/examples", async (c) => {
    const account = requireAccount(c);
    const body = await readJson(c);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const rawScramble = typeof body?.scramble === "string" ? body.scramble : "";
    const rawSolution = typeof body?.solution === "string" ? body.solution : "";
    const facelets = typeof body?.facelets === "string" ? body.facelets : "";

    if (name.length < 1 || name.length > 60) {
      throw new ApiError(400, "Give the example a name of 1–60 characters.");
    }
    if (rawScramble.length > 240 || rawSolution.length > 240) {
      throw new ApiError(400, "The saved algorithm is too long.");
    }
    const scramble = normalizeScramble(rawScramble);
    const solution = normalizeScramble(rawSolution);
    if (scramble === null || solution === null) {
      throw new ApiError(400, "The saved algorithms contain an invalid move.");
    }
    if (!scramble || !solution) {
      throw new ApiError(400, "The example needs both a scramble and a solution.");
    }

    const faceletError = validateFaceletString(facelets);
    if (faceletError) throw new ApiError(400, faceletError);

    const reconstructed = faceletsToFaceletString(applyScramble(scramble));
    if (reconstructed !== facelets) {
      throw new ApiError(400, "That scramble does not produce the saved schematic.");
    }

    const example = db.createExample(account.id, {
      name,
      scramble,
      solution,
      facelets,
      now: clock(),
    });
    return c.json({ example });
  });

  app.delete("/api/examples/:id", (c) => {
    const account = requireAccount(c);
    const deleted = db.deleteExample(c.req.param("id"), account.id);
    if (!deleted) throw new ApiError(404, "Example not found.");
    return c.json({ ok: true });
  });

  app.get("/api/blind/settings", (c) => {
    const account = requireAccount(c);
    return c.json({ settings: db.getBldSettings(account.id) });
  });

  app.put("/api/blind/settings", async (c) => {
    const account = requireAccount(c);
    const body = await readJson(c);
    const current = db.getBldSettings(account.id);
    const settings = parseBldSettings(body, current);
    return c.json({ settings: db.saveBldSettings(account.id, settings, clock()) });
  });

  app.post("/api/blind/evaluate", async (c) => {
    const account = requireAccount(c);
    const body = await readJson(c);
    const scramble = validateScramble(body?.scramble);
    const normalized = normalizeScramble(scramble);
    if (normalized === null) {
      throw new ApiError(400, "The scramble can only contain face turns: U, D, L, R, F, B.");
    }
    if (!normalized) throw new ApiError(400, "Scramble is required.");

    const mode = body?.mode;
    if (typeof mode !== "string" || !BLD_MODES.has(mode as BldMode)) {
      throw new ApiError(400, "Choose full solve, edges, or corners.");
    }
    const edgeInput = typeof body?.edgeInput === "string" ? body.edgeInput : "";
    const cornerInput = typeof body?.cornerInput === "string" ? body.cornerInput : "";
    if (edgeInput.length > 500 || cornerInput.length > 500) {
      throw new ApiError(400, "That memo is too long.");
    }

    const settings = db.getBldSettings(account.id);
    try {
      const evaluation = evaluateBld({
        scramble: normalized,
        settings,
        mode: mode as BldMode,
        edgeInput,
        cornerInput,
        parityPressed: body?.parityPressed === true,
      });
      return c.json({ evaluation });
    } catch (error) {
      throw new ApiError(
        400,
        error instanceof Error ? error.message : "That solution could not be checked.",
      );
    }
  });

  app.all("/api/*", (c) => c.json({ error: "Not found." }, 404));

  if (serveClient && clientDir) {
    app.use("*", serveStatic({ root: clientDir }));
    app.get("*", serveStatic({ path: join(clientDir, "index.html") }));
  } else {
    app.get("*", (c) => c.text("Not found", 404));
  }

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json({ error: error.message }, error.status as 400 | 401 | 404 | 409 | 429);
    }
    console.error(error);
    return c.json({ error: "Something went wrong on the server." }, 500);
  });

  return app;
}
