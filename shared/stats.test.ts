import { describe, expect, it } from "vitest";
import {
  bestTrimmedAverage,
  computeStats,
  effectiveMs,
  trimmedAverage,
} from "./stats";
import type { Penalty, SolveDto } from "./types";

let id = 0;
function solve(rawMs: number, penalty: Penalty = "none"): SolveDto {
  id += 1;
  return {
    id: `solve-${id}`,
    sessionId: "session",
    scramble: "R U R' U'",
    rawMs,
    penalty,
    category: "random",
    puzzle: "3x3",
    createdAt: id,
    updatedAt: id,
  };
}

describe("effectiveMs", () => {
  it("adds two seconds for +2 and hides DNFs", () => {
    expect(effectiveMs({ rawMs: 10_000, penalty: "none" })).toBe(10_000);
    expect(effectiveMs({ rawMs: 10_000, penalty: "plus2" })).toBe(12_000);
    expect(effectiveMs({ rawMs: 10_000, penalty: "dnf" })).toBeNull();
  });
});

describe("trimmedAverage", () => {
  it("returns null until the window is full", () => {
    expect(trimmedAverage([solve(1000), solve(2000)], 5)).toBeNull();
  });

  it("removes the best and worst of five", () => {
    const solves = [10_000, 12_000, 14_000, 16_000, 20_000].map((time) => solve(time));
    expect(trimmedAverage(solves, 5)).toBe(14_000);
  });

  it("removes the best and worst of twelve", () => {
    const solves = Array.from({ length: 12 }, (_, index) => solve(10_000 + index * 1000));
    expect(trimmedAverage(solves, 12)).toBe(15_500);
  });

  it("counts one DNF as the worst solve", () => {
    const solves = [solve(10_000), solve(11_000), solve(12_000), solve(13_000), solve(999, "dnf")];
    expect(trimmedAverage(solves, 5)).toBe(12_000);
  });

  it("returns DNF with two DNFs in the window", () => {
    const solves = [solve(10_000), solve(11_000), solve(12_000), solve(999, "dnf"), solve(999, "dnf")];
    expect(trimmedAverage(solves, 5)).toBe("dnf");
  });

  it("handles all-equal times without dropping the window", () => {
    const solves = Array.from({ length: 5 }, () => solve(10_000));
    expect(trimmedAverage(solves, 5)).toBe(10_000);
  });

  it("applies +2 before trimming", () => {
    const solves = [solve(10_000), solve(11_000), solve(12_000, "plus2"), solve(13_000), solve(14_000)];
    expect(trimmedAverage(solves, 5)).toBe(12_666.666666666666);
  });
});

describe("bestTrimmedAverage", () => {
  it("returns the best of all complete windows", () => {
    const solves = [
      solve(20_000),
      solve(21_000),
      solve(22_000),
      solve(23_000),
      solve(24_000),
      solve(10_000),
      solve(11_000),
      solve(12_000),
      solve(13_000),
      solve(14_000),
    ];
    expect(bestTrimmedAverage(solves, 5)).toBe(12_000);
  });

  it("skips DNF windows and uses the next best", () => {
    const solves = [
      solve(10_000),
      solve(11_000),
      solve(12_000),
      solve(13_000),
      solve(14_000),
      solve(9_000, "dnf"),
      solve(9_000, "dnf"),
      solve(20_000),
      solve(21_000),
      solve(22_000),
    ];
    expect(bestTrimmedAverage(solves, 5)).toBe(12_000);
  });

  it("returns DNF when every complete window has two DNFs", () => {
    const solves = [solve(10_000), solve(9_000, "dnf"), solve(9_000, "dnf"), solve(11_000), solve(12_000)];
    expect(bestTrimmedAverage(solves, 5)).toBe("dnf");
  });

  it("returns null until a complete window exists", () => {
    expect(bestTrimmedAverage([solve(1000), solve(2000)], 5)).toBeNull();
  });
});

describe("computeStats", () => {
  it("computes session mean, best and worst", () => {
    const stats = computeStats([
      solve(10_000),
      solve(12_000, "plus2"),
      solve(8_000),
      solve(99_000, "dnf"),
    ]);
    expect(stats.mean).toBe(10_666.666666666666);
    expect(stats.best).toBe(8_000);
    expect(stats.worst).toBe("dnf");
    expect(stats.dnfCount).toBe(1);
    expect(stats.validCount).toBe(3);
  });

  it("returns empty values for an empty session", () => {
    expect(computeStats([])).toEqual({
      ao5: null,
      ao12: null,
      bestAo5: null,
      bestAo12: null,
      mean: null,
      best: null,
      worst: null,
      validCount: 0,
      dnfCount: 0,
    });
  });
});
