import type { Puzzle, SolveCategory, SolveDto, StatsDto, StatValue } from "./types";

export function effectiveMs(solve: Pick<SolveDto, "rawMs" | "penalty">): number | null {
  if (solve.penalty === "dnf") return null;
  if (solve.penalty === "plus2") return solve.rawMs + 2000;
  return solve.rawMs;
}

function trimmedAverageOfWindow(values: readonly (number | null)[]): StatValue {
  let dnfCount = 0;
  for (const value of values) {
    if (value === null) dnfCount += 1;
  }

  if (dnfCount > 1) return "dnf";

  let remaining: number[];
  if (dnfCount === 1) {
    const finite = values
      .filter((value): value is number => value !== null)
      .sort((a, b) => a - b);
    remaining = finite.slice(1);
  } else {
    const finite = (values as number[]).slice().sort((a, b) => a - b);
    remaining = finite.slice(1, -1);
  }

  if (remaining.length === 0) return "dnf";
  return remaining.reduce((sum, value) => sum + value, 0) / remaining.length;
}

export function trimmedAverage(
  solves: readonly SolveDto[],
  windowSize: 5 | 12,
): StatValue {
  if (solves.length < windowSize) return null;
  return trimmedAverageOfWindow(solves.slice(-windowSize).map(effectiveMs));
}

export function bestTrimmedAverage(
  solves: readonly SolveDto[],
  windowSize: 5 | 12,
): StatValue {
  if (solves.length < windowSize) return null;
  let best: number | null = null;
  let sawDnf = false;
  for (let start = 0; start + windowSize <= solves.length; start += 1) {
    const average = trimmedAverageOfWindow(
      solves.slice(start, start + windowSize).map(effectiveMs),
    );
    if (average === "dnf") {
      sawDnf = true;
      continue;
    }
    if (average === null) continue;
    if (best === null || average < best) best = average;
  }
  return best ?? (sawDnf ? "dnf" : null);
}

export function computeStats(solves: readonly SolveDto[]): StatsDto {
  const effective = solves.map(effectiveMs);
  const valid = effective.filter((value): value is number => value !== null);
  const dnfCount = effective.length - valid.length;

  const mean: StatValue =
    valid.length === 0 ? (solves.length === 0 ? null : "dnf") : valid.reduce((sum, value) => sum + value, 0) / valid.length;

  const best: StatValue = valid.length === 0 ? null : Math.min(...valid);
  const worst: StatValue =
    solves.length === 0 ? null : dnfCount > 0 ? "dnf" : Math.max(...valid);

  return {
    ao5: trimmedAverage(solves, 5),
    ao12: trimmedAverage(solves, 12),
    bestAo5: bestTrimmedAverage(solves, 5),
    bestAo12: bestTrimmedAverage(solves, 12),
    mean,
    best,
    worst,
    validCount: valid.length,
    dnfCount,
  };
}

export function filterSolves(
  solves: readonly SolveDto[],
  category: SolveCategory,
  puzzle: Puzzle,
): SolveDto[] {
  return solves.filter((solve) => solve.category === category && solve.puzzle === puzzle);
}

export function computeStatsFor(
  solves: readonly SolveDto[],
  category: SolveCategory,
  puzzle: Puzzle,
): StatsDto {
  return computeStats(filterSolves(solves, category, puzzle));
}
