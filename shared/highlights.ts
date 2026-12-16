import type { PersonalBestDto, SolveDto } from "./types";
import { effectiveMs } from "./stats";

export type SolveHighlight = "pb" | "session-best";

function solveKey(category: SolveDto["category"], puzzle: SolveDto["puzzle"]): string {
  return `${category}|${puzzle}`;
}

/**
 * Marks the all-time PB solve in gold and the current session's best solve in green.
 * Gold wins when one solve is both.
 */
export function computeSolveHighlights(
  solves: readonly SolveDto[],
  personalBests: readonly PersonalBestDto[] | null,
): Record<string, SolveHighlight> {
  const allTime = new Map<string, number>();
  for (const best of personalBests ?? []) {
    if (best.bestMs !== null) allTime.set(solveKey(best.category, best.puzzle), best.bestMs);
  }

  const sessionBest = new Map<string, number>();
  for (const solve of solves) {
    const ms = effectiveMs(solve);
    if (ms === null) continue;
    const key = solveKey(solve.category, solve.puzzle);
    const current = sessionBest.get(key);
    if (current === undefined || ms < current) sessionBest.set(key, ms);
  }

  const highlights: Record<string, SolveHighlight> = {};
  for (const solve of solves) {
    const ms = effectiveMs(solve);
    if (ms === null) continue;
    const key = solveKey(solve.category, solve.puzzle);
    if (allTime.get(key) === ms) {
      highlights[solve.id] = "pb";
    } else if (sessionBest.get(key) === ms) {
      highlights[solve.id] = "session-best";
    }
  }
  return highlights;
}
