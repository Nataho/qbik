import type { AverageType, Puzzle, SolveCategory } from "./types";

export const SOLVE_CATEGORIES: SolveCategory[] = [
  "speedsolve",
  "random",
  "one-hand",
  "blindfolded",
];

export const CATEGORY_LABELS: Record<SolveCategory, string> = {
  speedsolve: "Speedsolve",
  random: "Random",
  "one-hand": "One hand",
  blindfolded: "Blindfolded",
};

export const DEFAULT_CATEGORY: SolveCategory = "random";

export const AVERAGE_TYPES: AverageType[] = ["ao5", "ao12"];

export const AVERAGE_LABELS: Record<AverageType, string> = {
  ao5: "AO5",
  ao12: "AO12",
};

export function isAverageType(value: unknown): value is AverageType {
  return value === "ao5" || value === "ao12";
}

export const PUZZLES: Puzzle[] = ["3x3", "2x2", "4x4", "5x5", "6x6", "7x7"];

export const PUZZLE_LABELS: Record<Puzzle, string> = {
  "3x3": "3x3",
  "2x2": "2x2",
  "4x4": "4x4",
  "5x5": "5x5",
  "6x6": "6x6",
  "7x7": "7x7",
};

export const PUZZLE_EVENTS: Record<Puzzle, string> = {
  "3x3": "333",
  "2x2": "222",
  "4x4": "444",
  "5x5": "555",
  "6x6": "666",
  "7x7": "777",
};

export const DEFAULT_PUZZLE: Puzzle = "3x3";

export function isSolveCategory(value: unknown): value is SolveCategory {
  return typeof value === "string" && (SOLVE_CATEGORIES as string[]).includes(value);
}

export function isPuzzle(value: unknown): value is Puzzle {
  return typeof value === "string" && (PUZZLES as string[]).includes(value);
}
