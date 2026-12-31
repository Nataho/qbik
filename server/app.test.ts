import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { QbikDb } from "./db";
import { applyScramble, faceletsToFaceletString } from "../shared/cube";
import type { BldEvaluation, BldSettings } from "../shared/bld";
import type { ScrambleDto } from "../shared/types";

const fakeScramble: ScrambleDto = {
  scramble: "R U R' U' F2 D B' L2",
  puzzle: "3x3",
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

async function createSession(
  app: ReturnType<typeof createApp>,
  cookie: string,
  category = "random",
  puzzle = "3x3",
): Promise<Response> {
  return jsonRequest(app, "/api/sessions/reset", {
    method: "POST",
    cookie,
    body: JSON.stringify({ category, puzzle }),
  });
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

  it("scopes auth cookies to a configured path prefix", async () => {
    const scopedApp = createApp({
      db,
      scrambles: { take: async () => fakeScramble },
      cookiePath: "/qbik",
      now: () => now,
    });
    const guest = await jsonRequest(scopedApp, "/api/auth/guest", { method: "POST" });
    const setCookie = guest.headers.get("set-cookie") || "";
    expect(setCookie).toContain("Path=/qbik");
    const cookie = cookieFrom(guest);
    const bootstrap = await jsonRequest(scopedApp, "/api/bootstrap", { cookie });
    expect(bootstrap.status).toBe(200);
  });

  it("creates a guest without silently starting a session", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    expect(guest.status).toBe(200);
    const cookie = cookieFrom(guest);

    const bootstrap = await jsonRequest(app, "/api/bootstrap", { cookie });
    expect(bootstrap.status).toBe(200);
    const body = await bootstrap.json() as {
      me: { kind: string };
      currentSession: unknown;
      solves: unknown[];
    };
    expect(body.me.kind).toBe("guest");
    expect(body.currentSession).toBeNull();
    expect(body.solves).toEqual([]);
  });

  it("records solves and applies penalties", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);
    await createSession(app, cookie);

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

  it("pauses the previous session on switch and keeps its solves", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);
    await createSession(app, cookie);
    await jsonRequest(app, "/api/solves", {
      method: "POST",
      cookie,
      body: JSON.stringify({ scramble: fakeScramble.scramble, rawMs: 10_000 }),
    });

    const reset = await createSession(app, cookie, "one-hand", "3x3");
    expect(reset.status).toBe(200);
    const resetBody = await reset.json() as { currentSession: { name: string; solveCount: number }; solves: unknown[] };
    expect(resetBody.currentSession.name).toBe("Session 2");
    expect(resetBody.currentSession.solveCount).toBe(0);
    expect(resetBody.solves).toEqual([]);

    const sessions = await jsonRequest(app, "/api/sessions", { cookie });
    const sessionsBody = await sessions.json() as {
      sessions: {
        name: string;
        category: string;
        puzzle: string;
        status: string;
        solveCount: number;
        isActive: boolean;
        endedAt: number | null;
      }[];
    };
    expect(sessionsBody.sessions).toHaveLength(2);
    expect(sessionsBody.sessions[0]!.name).toBe("Session 2");
    expect(sessionsBody.sessions[0]!.isActive).toBe(true);
    expect(sessionsBody.sessions[1]!.name).toBe("Session 1");
    expect(sessionsBody.sessions[1]!.solveCount).toBe(1);
    expect(sessionsBody.sessions[0]!.category).toBe("one-hand");
    expect(sessionsBody.sessions[0]!.status).toBe("active");
    expect(sessionsBody.sessions[1]!.status).toBe("paused");
    expect(sessionsBody.sessions[1]!.endedAt).toBeNull();
  });

  it("continues paused sessions, ends sessions, and locks ended solves", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);
    const firstStarted = await createSession(app, cookie, "one-hand", "3x3");
    const first = (await firstStarted.json()) as {
      currentSession: { id: string; status: string };
    };
    const firstSolveResponse = await jsonRequest(app, "/api/solves", {
      method: "POST",
      cookie,
      body: JSON.stringify({ scramble: fakeScramble.scramble, rawMs: 12_000 }),
    });
    const firstSolve = (await firstSolveResponse.json()) as { solve: { id: string } };

    await createSession(app, cookie, "speedsolve", "2x2");
    await jsonRequest(app, "/api/solves", {
      method: "POST",
      cookie,
      body: JSON.stringify({ scramble: fakeScramble.scramble, rawMs: 5_000 }),
    });

    const continued = await jsonRequest(app, `/api/sessions/${first.currentSession.id}/continue`, {
      method: "POST",
      cookie,
    });
    expect(continued.status).toBe(200);
    const continuedBody = (await continued.json()) as {
      currentSession: { id: string; status: string };
      solves: { id: string }[];
    };
    expect(continuedBody.currentSession).toMatchObject({
      id: first.currentSession.id,
      status: "active",
    });
    expect(continuedBody.solves.map((solve) => solve.id)).toEqual([firstSolve.solve.id]);

    const detail = await jsonRequest(app, `/api/sessions/${first.currentSession.id}`, { cookie });
    expect(detail.status).toBe(200);
    expect(((await detail.json()) as { solves: { id: string }[] }).solves).toHaveLength(1);
    const otherGuest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const otherDetail = await jsonRequest(app, `/api/sessions/${first.currentSession.id}`, {
      cookie: cookieFrom(otherGuest),
    });
    expect(otherDetail.status).toBe(404);

    const ended = await jsonRequest(app, "/api/sessions/end", { method: "POST", cookie });
    expect(ended.status).toBe(200);
    expect((await ended.json() as { session: { status: string; endedAt: number } }).session).toMatchObject({
      status: "ended",
      endedAt: now,
    });
    const noActiveSolve = await jsonRequest(app, "/api/solves", {
      method: "POST",
      cookie,
      body: JSON.stringify({ scramble: fakeScramble.scramble, rawMs: 7_000 }),
    });
    expect(noActiveSolve.status).toBe(409);

    const penaltyEnded = await jsonRequest(app, `/api/solves/${firstSolve.solve.id}`, {
      method: "PATCH",
      cookie,
      body: JSON.stringify({ penalty: "plus2" }),
    });
    expect(penaltyEnded.status).toBe(200);
    expect(
      ((await penaltyEnded.json()) as { solve: { penalty: string } }).solve.penalty,
    ).toBe("plus2");
    const deleteEnded = await jsonRequest(app, `/api/solves/${firstSolve.solve.id}`, {
      method: "DELETE",
      cookie,
    });
    expect(deleteEnded.status).toBe(409);

    const continueEnded = await jsonRequest(
      app,
      `/api/sessions/${first.currentSession.id}/continue`,
      { method: "POST", cookie },
    );
    expect(continueEnded.status).toBe(409);
  });

  it("creates, joins, and closes pad pairing rooms", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);

    const unauthorized = await jsonRequest(app, "/api/pads/rooms", { method: "POST" });
    expect(unauthorized.status).toBe(401);

    const createdRoom = await jsonRequest(app, "/api/pads/rooms", {
      method: "POST",
      cookie,
    });
    expect(createdRoom.status).toBe(200);
    const room = (await createdRoom.json()) as {
      roomId: string;
      code: string;
      displayToken: string;
    };
    expect(room.code).toHaveLength(6);
    expect(room.displayToken).toHaveLength(48);

    const left = await jsonRequest(app, "/api/pads/join", {
      method: "POST",
      body: JSON.stringify({ code: room.code, side: "left" }),
    });
    expect(left.status).toBe(200);
    expect(((await left.json()) as { side: string }).side).toBe("left");

    const right = await jsonRequest(app, "/api/pads/join", {
      method: "POST",
      body: JSON.stringify({ code: room.code, side: "right" }),
    });
    expect(right.status).toBe(200);

    const invalidSide = await jsonRequest(app, "/api/pads/join", {
      method: "POST",
      body: JSON.stringify({ code: room.code, side: "middle" }),
    });
    expect(invalidSide.status).toBe(400);

    const missing = await jsonRequest(app, "/api/pads/join", {
      method: "POST",
      body: JSON.stringify({ code: "NOPE99", side: "left" }),
    });
    expect(missing.status).toBe(404);

    const closed = await jsonRequest(app, `/api/pads/rooms/${room.roomId}/close`, {
      method: "POST",
      cookie,
    });
    expect(closed.status).toBe(200);
    const afterClose = await jsonRequest(app, "/api/pads/join", {
      method: "POST",
      body: JSON.stringify({ code: room.code, side: "left" }),
    });
    expect(afterClose.status).toBe(404);
  });

  it("sets a cube name only after a session ends and lists used cubes", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);
    const created = await createSession(app, cookie);
    const session = (await created.json()) as { currentSession: { id: string } };

    const tooEarly = await jsonRequest(app, `/api/sessions/${session.currentSession.id}/cube`, {
      method: "PATCH",
      cookie,
      body: JSON.stringify({ cubeName: "GAN 12" }),
    });
    expect(tooEarly.status).toBe(409);

    await jsonRequest(app, "/api/sessions/end", { method: "POST", cookie });
    const setCube = await jsonRequest(app, `/api/sessions/${session.currentSession.id}/cube`, {
      method: "PATCH",
      cookie,
      body: JSON.stringify({ cubeName: "  GAN 12  " }),
    });
    expect(setCube.status).toBe(200);
    const setBody = (await setCube.json()) as {
      session: { cubeName: string };
      cubeNames: string[];
    };
    expect(setBody.session.cubeName).toBe("GAN 12");
    expect(setBody.cubeNames).toEqual(["GAN 12"]);

    const tooLong = await jsonRequest(app, `/api/sessions/${session.currentSession.id}/cube`, {
      method: "PATCH",
      cookie,
      body: JSON.stringify({ cubeName: "x".repeat(61) }),
    });
    expect(tooLong.status).toBe(400);

    const second = await createSession(app, cookie);
    const secondSession = (await second.json()) as { currentSession: { id: string } };
    await jsonRequest(app, "/api/sessions/end", { method: "POST", cookie });
    await jsonRequest(app, `/api/sessions/${secondSession.currentSession.id}/cube`, {
      method: "PATCH",
      cookie,
      body: JSON.stringify({ cubeName: "RS3M" }),
    });
    const cubes = await jsonRequest(app, "/api/cubes", { cookie });
    expect((await cubes.json()) as { cubeNames: string[] }).toEqual({
      cubeNames: ["GAN 12", "RS3M"],
    });
  });

  it("promotes a guest to a user without losing solves", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);
    await createSession(app, cookie);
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
    await createSession(app, guestCookie);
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

  it("saves, lists and deletes a solved example", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);
    const scramble = "R U R' U'";
    const facelets = faceletsToFaceletString(applyScramble(scramble));

    const created = await jsonRequest(app, "/api/examples", {
      method: "POST",
      cookie,
      body: JSON.stringify({
        name: "Blindfolded example",
        scramble,
        solution: "U R U' R'",
        facelets,
      }),
    });
    expect(created.status).toBe(200);
    const createdBody = await created.json() as { example: { id: string; name: string; facelets: unknown } };
    expect(createdBody.example.name).toBe("Blindfolded example");

    const listed = await jsonRequest(app, "/api/examples", { cookie });
    const listedBody = await listed.json() as { examples: { id: string }[] };
    expect(listedBody.examples).toHaveLength(1);

    const deleted = await jsonRequest(app, `/api/examples/${createdBody.example.id}`, {
      method: "DELETE",
      cookie,
    });
    expect(deleted.status).toBe(200);
    const empty = await jsonRequest(app, "/api/examples", { cookie });
    expect((await empty.json() as { examples: unknown[] }).examples).toHaveLength(0);
  });

  it("deletes saved examples when the guest expires", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);
    const scramble = "R U";
    const facelets = faceletsToFaceletString(applyScramble(scramble));
    const saved = await jsonRequest(app, "/api/examples", {
      method: "POST",
      cookie,
      body: JSON.stringify({ name: "Temporary", scramble, solution: "U' R'", facelets }),
    });
    expect(saved.status).toBe(200);
    expect(
      (db.db.prepare("SELECT COUNT(*) AS count FROM saved_examples").get() as { count: number }).count,
    ).toBe(1);

    now += 4 * 60 * 60 * 1000 + 1;
    const expired = await jsonRequest(app, "/api/bootstrap", { cookie });
    expect(expired.status).toBe(401);
    expect(
      (db.db.prepare("SELECT COUNT(*) AS count FROM saved_examples").get() as { count: number }).count,
    ).toBe(0);
  });

  it("keeps examples private and rejects scrambles that do not match the schematic", async () => {
    const firstGuest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const firstCookie = cookieFrom(firstGuest);
    const scramble = "R U R' U'";
    const facelets = faceletsToFaceletString(applyScramble(scramble));

    const created = await jsonRequest(app, "/api/examples", {
      method: "POST",
      cookie: firstCookie,
      body: JSON.stringify({ name: "Mine", scramble, solution: "U R U' R'", facelets }),
    });
    const createdBody = await created.json() as { example: { id: string } };

    const mismatch = await jsonRequest(app, "/api/examples", {
      method: "POST",
      cookie: firstCookie,
      body: JSON.stringify({
        name: "Broken",
        scramble: "R U",
        solution: "U' R'",
        facelets,
      }),
    });
    expect(mismatch.status).toBe(400);

    const secondGuest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const secondCookie = cookieFrom(secondGuest);
    const stolen = await jsonRequest(app, `/api/examples/${createdBody.example.id}`, {
      method: "DELETE",
      cookie: secondCookie,
    });
    expect(stolen.status).toBe(404);
  });

  it("locks solves to the session category and puzzle and summarizes each session", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);

    const setSession = async (category: string, puzzle: string) => {
      const reset = await jsonRequest(app, "/api/sessions/reset", {
        method: "POST",
        cookie,
        body: JSON.stringify({ category, puzzle }),
      });
      expect(reset.status).toBe(200);
    };

    await setSession("speedsolve", "3x3");
    const inputs = [
      { rawMs: 10_000 },
      { rawMs: 11_000 },
      { rawMs: 12_000 },
      { rawMs: 13_000 },
      { rawMs: 14_000 },
      { rawMs: 15_000 },
    ];
    for (const input of inputs) {
      const created = await jsonRequest(app, "/api/solves", {
        method: "POST",
        cookie,
        body: JSON.stringify({ ...input, scramble: fakeScramble.scramble }),
      });
      expect(created.status).toBe(200);
      const body = (await created.json()) as { solve: { category: string; puzzle: string } };
      expect(body.solve.category).toBe("speedsolve");
      expect(body.solve.puzzle).toBe("3x3");
    }

    await setSession("one-hand", "3x3");
    const oneHand = await jsonRequest(app, "/api/solves", {
      method: "POST",
      cookie,
      body: JSON.stringify({ scramble: fakeScramble.scramble, rawMs: 20_000 }),
    });
    expect(((await oneHand.json()) as { solve: { category: string } }).solve.category).toBe(
      "one-hand",
    );

    await setSession("random", "4x4");
    // A stale client cannot override the session setup.
    const fourByFour = await jsonRequest(app, "/api/solves", {
      method: "POST",
      cookie,
      body: JSON.stringify({
        scramble: fakeScramble.scramble,
        rawMs: 40_000,
        category: "feet",
        puzzle: "9x9",
      }),
    });
    const fourBody = (await fourByFour.json()) as { solve: { category: string; puzzle: string } };
    expect(fourBody.solve.category).toBe("random");
    expect(fourBody.solve.puzzle).toBe("4x4");

    const sessions = await jsonRequest(app, "/api/sessions", { cookie });
    const sessionBody = (await sessions.json()) as {
      sessions: {
        name: string;
        category: string;
        puzzle: string;
        categories: {
          category: string;
          puzzle: string;
          bestMs: number | null;
          bestAo5: number | "dnf" | null;
          bestAo12: number | "dnf" | null;
          meanMs: number | null;
          solveCount: number;
        }[];
      }[];
    };
    expect(sessionBody.sessions.map((session) => session.category)).toEqual([
      "random",
      "one-hand",
      "speedsolve",
    ]);
    expect(sessionBody.sessions.map((session) => session.puzzle)).toEqual([
      "4x4",
      "3x3",
      "3x3",
    ]);
    const categories = sessionBody.sessions[2]!.categories;
    const speedsolve = categories.find(
      (entry) => entry.category === "speedsolve" && entry.puzzle === "3x3",
    )!;
    expect(speedsolve.solveCount).toBe(6);
    expect(speedsolve.bestMs).toBe(10_000);
    expect(speedsolve.bestAo5).toBe(12_000);
    expect(speedsolve.bestAo12).toBeNull();
    expect(speedsolve.meanMs).toBe(12_500);

    const bests = await jsonRequest(app, "/api/personal-bests", { cookie });
    const bestBody = (await bests.json()) as {
      personalBests: {
        category: string;
        puzzle: string;
        bestMs: number | null;
        meanMs: number | null;
        bestAo5: number | "dnf" | null;
        bestAo12: number | "dnf" | null;
        solveCount: number;
      }[];
    };
    const speedBest = bestBody.personalBests.find(
      (entry) => entry.category === "speedsolve" && entry.puzzle === "3x3",
    )!;
    expect(speedBest.bestMs).toBe(10_000);
    expect(speedBest.meanMs).toBe(12_500);
    expect(speedBest.solveCount).toBe(6);
    expect(speedBest.bestAo5).toBe(12_000);
    expect(speedBest.bestAo12).toBeNull();
  });

  it("starts without an active session, uses Random 3x3 defaults and validates setup", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);

    const bootstrap = await jsonRequest(app, "/api/bootstrap", { cookie });
    const bootstrapBody = (await bootstrap.json()) as {
      currentSession: unknown;
    };
    expect(bootstrapBody.currentSession).toBeNull();

    // Starting from no active session creates the first selected session.
    const switched = await jsonRequest(app, "/api/sessions/reset", {
      method: "POST",
      cookie,
      body: JSON.stringify({ category: "one-hand", puzzle: "2x2" }),
    });
    expect(switched.status).toBe(200);
    const switchedBody = (await switched.json()) as {
      currentSession: { name: string; category: string; puzzle: string; status: string };
    };
    expect(switchedBody.currentSession).toMatchObject({
      name: "Session 1",
      category: "one-hand",
      puzzle: "2x2",
      status: "active",
    });

    const created = await jsonRequest(app, "/api/solves", {
      method: "POST",
      cookie,
      body: JSON.stringify({ scramble: fakeScramble.scramble, rawMs: 9_000 }),
    });
    const body = (await created.json()) as { solve: { category: string; puzzle: string } };
    expect(body.solve.category).toBe("one-hand");
    expect(body.solve.puzzle).toBe("2x2");

    const badCategory = await jsonRequest(app, "/api/sessions/reset", {
      method: "POST",
      cookie,
      body: JSON.stringify({ category: "feet", puzzle: "3x3" }),
    });
    expect(badCategory.status).toBe(400);

    const badPuzzle = await jsonRequest(app, "/api/sessions/reset", {
      method: "POST",
      cookie,
      body: JSON.stringify({ category: "random", puzzle: "9x9" }),
    });
    expect(badPuzzle.status).toBe(400);

    const badAverage = await jsonRequest(app, "/api/sessions/reset", {
      method: "POST",
      cookie,
      body: JSON.stringify({ category: "random", puzzle: "3x3", averageType: "ao100" }),
    });
    expect(badAverage.status).toBe(400);

    const ao12 = await jsonRequest(app, "/api/sessions/reset", {
      method: "POST",
      cookie,
      body: JSON.stringify({ category: "random", puzzle: "3x3", averageType: "ao12" }),
    });
    expect(ao12.status).toBe(200);
    const ao12Body = (await ao12.json()) as {
      currentSession: { averageType: string; status: string };
    };
    expect(ao12Body.currentSession).toMatchObject({ averageType: "ao12", status: "active" });
    const reloaded = await jsonRequest(app, "/api/bootstrap", { cookie });
    expect(
      ((await reloaded.json()) as { currentSession: { averageType: string } }).currentSession
        .averageType,
    ).toBe("ao12");
  });

  it("generates the requested puzzle scramble and validates the puzzle", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);
    let requested: string | null = null;
    const puzzleApp = createApp({
      db,
      scrambles: {
        take: async (puzzle) => {
          requested = puzzle;
          return {
            ...fakeScramble,
            puzzle,
            facelets: puzzle === "3x3" ? fakeScramble.facelets : null,
          };
        },
      },
      now: () => now,
    });

    const response = await jsonRequest(puzzleApp, "/api/scramble?puzzle=2x2", { cookie });
    expect(response.status).toBe(200);
    expect(requested).toBe("2x2");
    const body = (await response.json()) as { puzzle: string; facelets: unknown };
    expect(body.puzzle).toBe("2x2");
    expect(body.facelets).toBeNull();

    const invalid = await jsonRequest(puzzleApp, "/api/scramble?puzzle=9x9", { cookie });
    expect(invalid.status).toBe(400);
  });

  it("stores timer settings per account", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);

    const defaults = await jsonRequest(app, "/api/timer/settings", { cookie });
    expect(defaults.status).toBe(200);
    expect((await defaults.json()) as { settings: unknown }).toEqual({
      settings: { inspectionEnabled: true, hideTimer: false, animationsEnabled: true },
    });

    const saved = await jsonRequest(app, "/api/timer/settings", {
      method: "PUT",
      cookie,
      body: JSON.stringify({ inspectionEnabled: false, hideTimer: true, animationsEnabled: false }),
    });
    expect(saved.status).toBe(200);
    expect((await saved.json()) as { settings: unknown }).toEqual({
      settings: { inspectionEnabled: false, hideTimer: true, animationsEnabled: false },
    });

    const bad = await jsonRequest(app, "/api/timer/settings", {
      method: "PUT",
      cookie,
      body: JSON.stringify({ inspectionEnabled: "yes" }),
    });
    expect(bad.status).toBe(400);

    const second = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const secondCookie = cookieFrom(second);
    const secondSettings = await jsonRequest(app, "/api/timer/settings", { cookie: secondCookie });
    expect((await secondSettings.json()) as { settings: unknown }).toEqual({
      settings: { inspectionEnabled: true, hideTimer: false, animationsEnabled: true },
    });
  });

  it("stores an inspection penalty with a new solve", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);
    await createSession(app, cookie);

    for (const penalty of ["plus2", "dnf"]) {
      const created = await jsonRequest(app, "/api/solves", {
        method: "POST",
        cookie,
        body: JSON.stringify({
          scramble: fakeScramble.scramble,
          rawMs: 12_000,
          penalty,
        }),
      });
      expect(created.status).toBe(200);
      const body = (await created.json()) as { solve: { penalty: string } };
      expect(body.solve.penalty).toBe(penalty);
    }

    const invalid = await jsonRequest(app, "/api/solves", {
      method: "POST",
      cookie,
      body: JSON.stringify({
        scramble: fakeScramble.scramble,
        rawMs: 12_000,
        penalty: "inspection",
      }),
    });
    expect(invalid.status).toBe(400);
  });

  it("stores blindfold settings per account and verifies a matching memo", async () => {
    const guest = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const cookie = cookieFrom(guest);

    const defaults = await jsonRequest(app, "/api/blind/settings", { cookie });
    expect(defaults.status).toBe(200);
    const defaultsBody = (await defaults.json()) as { settings: BldSettings };
    expect(defaultsBody.settings).toEqual({
      front: "F",
      top: "U",
      edgeRead: "top",
      parityEnabled: true,
      edgeLabels: "ABCDEFGHIJKLMNOPQRSTUVWX",
      cornerLabels: "ABCDEFGHIJKLMNOPQRSTUVWX",
    });

    const saved = await jsonRequest(app, "/api/blind/settings", {
      method: "PUT",
      cookie,
      body: JSON.stringify({
        front: "R",
        top: "U",
        edgeRead: "side",
        parityEnabled: false,
        edgeLabels: "ZYXWVUTSRQPONMLKJIHGFEDC",
        cornerLabels: "CDEFGHIJKLMNOPQRSTUVWXYZ",
      }),
    });
    expect(saved.status).toBe(200);
    const savedBody = (await saved.json()) as { settings: BldSettings };
    expect(savedBody.settings).toMatchObject({
      front: "R",
      top: "U",
      edgeRead: "side",
      parityEnabled: false,
      edgeLabels: "ZYXWVUTSRQPONMLKJIHGFEDC",
      cornerLabels: "CDEFGHIJKLMNOPQRSTUVWXYZ",
    });

    const scramble = "R U R' U' F2 D B' L2";
    const empty = await jsonRequest(app, "/api/blind/evaluate", {
      method: "POST",
      cookie,
      body: JSON.stringify({
        scramble,
        mode: "full",
        edgeInput: "",
        cornerInput: "",
        parityPressed: false,
      }),
    });
    expect(empty.status).toBe(200);
    const emptyBody = (await empty.json()) as { evaluation: BldEvaluation };
    expect(emptyBody.evaluation.pass).toBe(false);
    expect(emptyBody.evaluation.edge.reference.length).toBeGreaterThan(0);

    const checked = await jsonRequest(app, "/api/blind/evaluate", {
      method: "POST",
      cookie,
      body: JSON.stringify({
        scramble,
        mode: "full",
        edgeInput: emptyBody.evaluation.edge.reference.join(""),
        cornerInput: emptyBody.evaluation.corner.reference.join(""),
        parityPressed: false,
      }),
    });
    expect(checked.status).toBe(200);
    const checkedBody = (await checked.json()) as { evaluation: BldEvaluation };
    expect(checkedBody.evaluation.pass).toBe(true);
    expect(checkedBody.evaluation.parity.enabled).toBe(false);

    const reloaded = await jsonRequest(app, "/api/blind/settings", { cookie });
    expect(((await reloaded.json()) as { settings: BldSettings }).settings.edgeRead).toBe("side");
  });

  it("rejects invalid blind settings and keeps accounts separate", async () => {
    const first = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const firstCookie = cookieFrom(first);

    const opposite = await jsonRequest(app, "/api/blind/settings", {
      method: "PUT",
      cookie: firstCookie,
      body: JSON.stringify({ front: "F", top: "B" }),
    });
    expect(opposite.status).toBe(400);

    const same = await jsonRequest(app, "/api/blind/settings", {
      method: "PUT",
      cookie: firstCookie,
      body: JSON.stringify({ front: "F", top: "F" }),
    });
    expect(same.status).toBe(400);

    const duplicateLabels = await jsonRequest(app, "/api/blind/settings", {
      method: "PUT",
      cookie: firstCookie,
      body: JSON.stringify({ edgeLabels: "A".repeat(24) }),
    });
    expect(duplicateLabels.status).toBe(400);

    const badRead = await jsonRequest(app, "/api/blind/settings", {
      method: "PUT",
      cookie: firstCookie,
      body: JSON.stringify({ edgeRead: "middle" }),
    });
    expect(badRead.status).toBe(400);

    const badFace = await jsonRequest(app, "/api/blind/settings", {
      method: "PUT",
      cookie: firstCookie,
      body: JSON.stringify({ front: "X" }),
    });
    expect(badFace.status).toBe(400);

    const valid = await jsonRequest(app, "/api/blind/settings", {
      method: "PUT",
      cookie: firstCookie,
      body: JSON.stringify({ front: "R", top: "U", edgeRead: "side" }),
    });
    expect(valid.status).toBe(200);

    const second = await jsonRequest(app, "/api/auth/guest", { method: "POST" });
    const secondCookie = cookieFrom(second);
    const secondSettings = await jsonRequest(app, "/api/blind/settings", { cookie: secondCookie });
    expect(((await secondSettings.json()) as { settings: BldSettings }).settings).toMatchObject({
      front: "F",
      top: "U",
      edgeRead: "top",
    });
  });

  it("requires an account for blind settings and evaluation", async () => {
    const settings = await jsonRequest(app, "/api/blind/settings");
    expect(settings.status).toBe(401);

    const evaluation = await jsonRequest(app, "/api/blind/evaluate", {
      method: "POST",
      body: JSON.stringify({
        scramble: "R U",
        mode: "full",
        edgeInput: "",
        cornerInput: "",
        parityPressed: false,
      }),
    });
    expect(evaluation.status).toBe(401);
  });
});
