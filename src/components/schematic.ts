import type { FaceName } from "../../shared/types";

export const SCHEMATIC_POSITIONS: Record<FaceName, { col: number; row: number }> = {
  U: { col: 1, row: 0 },
  L: { col: 0, row: 1 },
  F: { col: 1, row: 1 },
  R: { col: 2, row: 1 },
  B: { col: 3, row: 1 },
  D: { col: 1, row: 2 },
};

export const SCHEMATIC_FACE_ORDER: FaceName[] = ["U", "L", "F", "R", "B", "D"];

export const STICKER_COLORS: Record<string, string> = {
  U: "#f4f4ee",
  D: "#ffd500",
  F: "#00a651",
  R: "#d7263d",
  B: "#2f6fed",
  L: "#ff6a00",
};

export const FACE_LABELS: Record<FaceName, string> = {
  U: "U",
  L: "L",
  F: "F",
  R: "R",
  B: "B",
  D: "D",
};

export const CENTER_INDEX = 4;
