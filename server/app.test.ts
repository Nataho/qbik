import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { QbikDb } from "./db";
import type { ScrambleDto } from "../shared/types";

const fakeScramble: ScrambleDto = {
  scramble: "R U R' U' F2 D B' L2",
  facelets: {
    U: Array(9).fill("U"),
    R: Array(9).fill("R"),
    F: Array(9).fill("F"),
    D: Array(9).fill("D"),
    L: Array(9).fill("L"),
    B: Array(9).fill("B"),
  },
};

function cookieFrom(response: Response): string {
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) throw new Error("No set-cookie header");
  return setCookie.split(";")[0]!;
}

async function jsonRequest(
  app: ReturnType<typeof createApp>,
  path: string,
  init: RequestInit & { cookie?: string } = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json");
  if (init.cookie) headers.set("cookie", init.cookie);
  return app.request(path, { ...init, headers });
}

describe("Qbik API", () => {
  let db: QbikDb;
  let app: ReturnType<typeof createApp>;
  let now: number;

  beforeEach(() => {
    db = new QbikDb(":memory:");
    now = 1_700_000_000_000;
    app = createApp({
      db,
      scrambles: { take: async () => fakeScramble },
      now: () => now,
    });
  });

  it("creates a guest and a current session", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    expect(guest.status).toBe(200);
    const cookie = cookieFrom(guest);

    const bootstrap = await jsonRequest(app, "/api/bootstrap", { cookie });
    expect(bootstrap.status).toBe(200);
    const body = await bootstrap.json() as { me: { kind: string }; currentSession: { name: string; solveCount: number }; solves: unknown[] };
    expect(body.me.kind).toBe("guest");
    expect(body.currentSession.name).toBe("Session 1");
    expect(body.currentSession.solveCount).toBe(0);
    expect(body.solves).toEqual([]);
  });

  it("records solves and applies penalties", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);

    const created = await jsonRequest(app, "/api/solves", {
      method: "POST",
      cookie,
      body: JSON.stringify({ scramble: fakeScramble.scramble, rawMs: 12_345 }),
    });
    expect(created.status).toBe(200);
    const { solve } = await created.json() as { solve: { id: string; penalty: string } };

    const patched = await jsonRequest(app, `/api/solves/${solve.id}`, {
      method: "PATCH",
      cookie,
      body: JSON.stringify({ penalty: "plus2" }),
    });
    expect(patched.status).toBe(200);
    expect((await patched.json() as { solve: { penalty: string } }).solve.penalty).toBe("plus2");

    const bootstrap = await jsonRequest(app, "/api/bootstrap", { cookie });
    const body = await bootstrap.json() as { solves: { penalty: string }[] };
    expect(body.solves).toHaveLength(1);
    expect(body.solves[0]!.penalty).toBe("plus2");
  });

  it("archives the session on reset and keeps its solves in history", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);
    await jsonRequest(app, "/api/solves", {
      method: "POST",
      cookie,
      body: JSON.stringify({ scramble: fakeScramble.scramble, rawMs: 10_000 }),
    });

    const reset = await jsonRequest(app, "/api/sessions/reset", { method: "POST", cookie });
    expect(reset.status).toBe(200);
    const resetBody = await reset.json() as { currentSession: { name: string; solveCount: number }; solves: unknown[] };
    expect(resetBody.currentSession.name).toBe("Session 2");
    expect(resetBody.currentSession.solveCount).toBe(0);
    expect(resetBody.solves).toEqual([]);

    const sessions = await jsonRequest(app, "/api/sessions", { cookie });
    const sessionsBody = await sessions.json() as { sessions: { name: string; solveCount: number; isActive: boolean; endedAt: number | null }[] };
    expect(sessionsBody.sessions).toHaveLength(2);
    expect(sessionsBody.sessions[0]!.name).toBe("Session 2");
    expect(sessionsBody.sessions[0]!.isActive).toBe(true);
    expect(sessionsBody.sessions[1]!.name).toBe("Session 1");
    expect(sessionsBody.sessions[1]!.solveCount).toBe(1);
    expect(sessionsBody.sessions[1]!.endedAt).toBe(now);
  });

  it("promotes a guest to a user without losing solves", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);
    await jsonRequest(app, "/api/solves", {
      method: "POST",
      cookie,
      body: JSON.stringify({ scramble: fakeScramble.scramble, rawMs: 9_000 }),
    });

    const registered = await jsonRequest(app, "/api/auth/register", {
      method: "POST",
      cookie,
      body: JSON.stringify({ username: "Nataho", password: "correct horse" }),
    });
    expect(registered.status).toBe(200);
    const body = await registered.json() as { me: { kind: string; username: string } };
    expect(body.me.kind).toBe("user");
    expect(body.me.username).toBe("Nataho");

    const bootstrap = await jsonRequest(app, "/api/bootstrap", { cookie });
    const bootstrapBody = await bootstrap.json() as { solves: unknown[] };
    expect(bootstrapBody.solves).toHaveLength(1);
  });

  it("imports a guest's solves when logging into an existing account", async () => {
    const registered = await jsonRequest(app, "/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "owner", password: "password123" }),
    });
    const ownerCookie = cookieFrom(registered);
    await jsonRequest(app, "/api/auth/logout", { method: "POST", cookie: ownerCookie });

    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const guestCookie = cookieFrom(guest);
    await jsonRequest(app, "/api/solves", {
      method: "POST",
      cookie: guestCookie,
      body: JSON.stringify({ scramble: fakeScramble.scramble, rawMs: 8_000 }),
    });

    const login = await jsonRequest(app, "/api/auth/login", {
      method: "POST",
      cookie: guestCookie,
      body: JSON.stringify({ username: "owner", password: "password123", importGuestSolves: true }),
    });
    expect(login.status).toBe(200);
    const loginBody = await login.json() as { importedGuestSolves: boolean };
    expect(loginBody.importedGuestSolves).toBe(true);

    const sessions = await jsonRequest(app, "/api/sessions", { cookie: cookieFrom(login) });
    const sessionsBody = await sessions.json() as { sessions: { name: string; solveCount: number }[] };
    expect(sessionsBody.sessions.some((session) => session.name.startsWith("Guest ·") && session.solveCount === 1)).toBe(true);
  });

  it("expires guests after four hours of inactivity but keeps users", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const guestCookie = cookieFrom(guest);
    const guestBody = await guest.json() as { me: { id: string } };
    now += 4 * 60 * 60 * 1000 + 1;

    const expired = await jsonRequest(app, "/api/bootstrap", { cookie: guestCookie });
    expect(expired.status).toBe(401);
    expect(db.getAccount(guestBody.me.id)).toBeNull();
  });

  it("rejects bad login credentials", async () => {
    await jsonRequest(app, "/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ username: "owner", password: "password123" }),
    });
    const bad = await jsonRequest(app, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: "owner", password: "wrong" }),
    });
    expect(bad.status).toBe(401);
  });

  it("serves official-scramble-shaped data", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);
    const response = await jsonRequest(app, "/api/scramble", { cookie });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(fakeScramble);
  });
});
