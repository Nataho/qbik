import type {
  AverageType,
  AuthResponseDto,
  BootstrapDto,
  MeDto,
  Penalty,
  PersonalBestDto,
  Puzzle,
  ScrambleDto,
  SessionResetResponseDto,
  SessionDetailDto,
  SavedExampleDto,
  SessionSummaryDto,
  SolveCategory,
  SolveDto,
  TimerSettingsDto,
} from "../shared/types";
import { getBasePath } from "./lib/basePath";
import type { PadJoinDto, PadRoomDto, PadSide } from "../shared/pad";
import type { BldEvaluation, BldMode, BldSettings } from "../shared/bld";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(`${getBasePath()}${path}`, {
    credentials: "same-origin",
    ...init,
    headers,
  });

  let body: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (!response.ok) {
    const message =
      body && typeof body === "object" && "error" in body && typeof body.error === "string"
        ? body.error
        : `Request failed (${response.status})`;
    throw new ApiError(response.status, message);
  }

  return body as T;
}

export const api = {
  ensureGuest(): Promise<{ me: MeDto }> {
    return request("/api/auth/guest", { method: "POST" });
  },

  bootstrap(): Promise<BootstrapDto> {
    return request("/api/bootstrap");
  },

  register(input: { username: string; password: string }): Promise<AuthResponseDto> {
    return request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  login(input: {
    username: string;
    password: string;
    importGuestSolves: boolean;
  }): Promise<AuthResponseDto> {
    return request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  logout(): Promise<{ ok: true }> {
    return request("/api/auth/logout", { method: "POST" });
  },

  scramble(puzzle: Puzzle = "3x3"): Promise<ScrambleDto> {
    return request(`/api/scramble?puzzle=${encodeURIComponent(puzzle)}`);
  },

  createSolve(input: {
    scramble: string;
    rawMs: number;
    penalty?: Penalty;
  }): Promise<{ solve: SolveDto }> {
    return request("/api/solves", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  personalBests(): Promise<{ personalBests: PersonalBestDto[] }> {
    return request("/api/personal-bests");
  },

  timerSettings(): Promise<{ settings: TimerSettingsDto }> {
    return request("/api/timer/settings");
  },

  saveTimerSettings(settings: TimerSettingsDto): Promise<{ settings: TimerSettingsDto }> {
    return request("/api/timer/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    });
  },

  updatePenalty(solveId: string, penalty: Penalty): Promise<{ solve: SolveDto }> {
    return request(`/api/solves/${encodeURIComponent(solveId)}`, {
      method: "PATCH",
      body: JSON.stringify({ penalty }),
    });
  },

  deleteSolve(solveId: string): Promise<{ ok: true }> {
    return request(`/api/solves/${encodeURIComponent(solveId)}`, {
      method: "DELETE",
    });
  },

  resetSession(input: {
    category: SolveCategory;
    puzzle: Puzzle;
    averageType: AverageType;
  }): Promise<SessionResetResponseDto> {
    return request("/api/sessions/reset", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  endSession(): Promise<SessionDetailDto> {
    return request("/api/sessions/end", { method: "POST" });
  },

  continueSession(id: string): Promise<SessionResetResponseDto> {
    return request(`/api/sessions/${encodeURIComponent(id)}/continue`, { method: "POST" });
  },

  sessions(): Promise<{ sessions: SessionSummaryDto[] }> {
    return request("/api/sessions");
  },

  session(id: string): Promise<SessionDetailDto> {
    return request(`/api/sessions/${encodeURIComponent(id)}`);
  },

  cubeNames(): Promise<{ cubeNames: string[] }> {
    return request("/api/cubes");
  },

  setSessionCube(
    id: string,
    cubeName: string,
  ): Promise<{ session: SessionSummaryDto; cubeNames: string[] }> {
    return request(`/api/sessions/${encodeURIComponent(id)}/cube`, {
      method: "PATCH",
      body: JSON.stringify({ cubeName }),
    });
  },

  examples(): Promise<{ examples: SavedExampleDto[] }> {
    return request("/api/examples");
  },

  saveExample(input: {
    name: string;
    scramble: string;
    solution: string;
    facelets: string;
  }): Promise<{ example: SavedExampleDto }> {
    return request("/api/examples", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  deleteExample(id: string): Promise<{ ok: true }> {
    return request(`/api/examples/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  createPadRoom(): Promise<PadRoomDto> {
    return request("/api/pads/rooms", { method: "POST" });
  },

  joinPadRoom(input: { code: string; side: PadSide }): Promise<PadJoinDto> {
    return request("/api/pads/join", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  closePadRoom(id: string): Promise<{ ok: true }> {
    return request(`/api/pads/rooms/${encodeURIComponent(id)}/close`, { method: "POST" });
  },

  bldSettings(): Promise<{ settings: BldSettings }> {
    return request("/api/blind/settings");
  },

  saveBldSettings(settings: BldSettings): Promise<{ settings: BldSettings }> {
    return request("/api/blind/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    });
  },

  evaluateBld(input: {
    scramble: string;
    mode: BldMode;
    edgeInput: string;
    cornerInput: string;
    parityPressed: boolean;
  }): Promise<{ evaluation: BldEvaluation }> {
    return request("/api/blind/evaluate", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
};
