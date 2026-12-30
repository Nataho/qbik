import { describe, expect, it } from "vitest";
import { computeSolveHighlights } from "./highlights";
import type { PersonalBestDto, SolveDto } from "./types";

let seq = 0;

function solve(partial: Partial<SolveDto> & Pick<SolveDto, "rawMs">): SolveDto {
  seq += 1;
  return {
    id: `s${seq}`,
    sessionId: "session",
    scramble: "R U R'",
    penalty: "none",
    category: "random",
    puzzle: "3x3",
    createdAt: seq,
    updatedAt: seq,
    ...partial,
  };
}

function best(partial: Partial<PersonalBestDto> & Pick<PersonalBestDto, "bestMs">): PersonalBestDto {
  return {
    category: "random",
    puzzle: "3x3",
    solveCount: 1,
    dnfCount: 0,
    meanMs: partial.bestMs,
    bestAo5: null,
    bestAo12: null,
    ...partial,
  };
}

describe("computeSolveHighlights", () => {
  it("marks the all-time PB in gold ahead of the session best", () => {
    const a = solve({ rawMs: 12_000 });
    const b = solve({ rawMs: 9_000 });
    const c = solve({ rawMs: 10_000 });
    const highlights = computeSolveHighlights([a, b, c], [best({ bestMs: 9_000 })]);
    expect(highlights[b.id]).toBe("pb");
    expect(highlights[c.id]).toBeUndefined();
    expect(highlights[a.id]).toBeUndefined();
  });

  it("keeps the session best green when the all-time PB came from an earlier session", () => {
    const a = solve({ rawMs: 10_000 });
    const b = solve({ rawMs: 11_000 });
    const highlights = computeSolveHighlights([a, b], [best({ bestMs: 8_000 })]);
    expect(highlights[a.id]).toBe("session-best");
    expect(highlights[b.id]).toBeUndefined();
  });

  it("ignores DNFs and uses the +2 penalty", () => {
    const dnf = solve({ rawMs: 5_000, penalty: "dnf" });
    const plus2 = solve({ rawMs: 8_000, penalty: "plus2" });
    const clean = solve({ rawMs: 10_500 });
    const highlights = computeSolveHighlights([dnf, plus2, clean], [best({ bestMs: 10_000 })]);
    expect(highlights[dnf.id]).toBeUndefined();
    expect(highlights[plus2.id]).toBe("pb");
    expect(highlights[clean.id]).toBeUndefined();
  });

  it("scopes session bests by category and puzzle", () => {
    const three = solve({ rawMs: 15_000, puzzle: "3x3" });
    const two = solve({ rawMs: 4_000, puzzle: "2x2" });
    const highlights = computeSolveHighlights([three, two], []);
    expect(highlights[three.id]).toBe("session-best");
    expect(highlights[two.id]).toBe("session-best");
  });
});
