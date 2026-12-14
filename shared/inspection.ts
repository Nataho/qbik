import type { Penalty } from "./types";

export const INSPECTION_MS = 15_000;
export const INSPECTION_DNF_MS = 17_000;

export function inspectionPenalty(elapsedMs: number): Penalty {
  if (elapsedMs <= INSPECTION_MS) return "none";
  if (elapsedMs <= INSPECTION_DNF_MS) return "plus2";
  return "dnf";
}

export function inspectionRemainingSeconds(elapsedMs: number): number {
  return Math.max(0, Math.ceil((INSPECTION_MS - elapsedMs) / 1000));
}
