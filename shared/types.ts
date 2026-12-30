export type Penalty = "none" | "plus2" | "dnf";

export type SolveCategory = "speedsolve" | "random" | "one-hand" | "blindfolded";

export type Puzzle = "3x3" | "2x2" | "4x4" | "5x5" | "6x6" | "7x7";
export type SessionStatus = "active" | "paused" | "ended";
export type AverageType = "ao5" | "ao12";

export interface SolveDto {
  id: string;
  sessionId: string;
  scramble: string;
  rawMs: number;
  penalty: Penalty;
  category: SolveCategory;
  puzzle: Puzzle;
  createdAt: number;
  updatedAt: number;
}

export type FaceName = "U" | "R" | "F" | "D" | "L" | "B";

export type Facelets = Record<FaceName, string[]>;

export interface ScrambleDto {
  scramble: string;
  puzzle: Puzzle;
  facelets: Facelets | null;
}

export interface MeDto {
  id: string;
  kind: "user" | "guest";
  username: string | null;
  createdAt: number;
  expiresAt: number | null;
}

export interface CurrentSessionDto {
  id: string;
  name: string;
  category: SolveCategory;
  puzzle: Puzzle;
  status: SessionStatus;
  averageType: AverageType;
  startedAt: number;
  endedAt: number | null;
  solveCount: number;
}

export interface SessionCategorySummaryDto {
  category: SolveCategory;
  puzzle: Puzzle;
  solveCount: number;
  dnfCount: number;
  bestMs: number | null;
  bestAo5: StatValue;
  bestAo12: StatValue;
  meanMs: number | null;
}

export interface SessionSummaryDto {
  id: string;
  name: string;
  category: SolveCategory;
  puzzle: Puzzle;
  status: SessionStatus;
  averageType: AverageType;
  cubeName: string | null;
  startedAt: number;
  endedAt: number | null;
  solveCount: number;
  dnfCount: number;
  bestMs: number | null;
  meanMs: number | null;
  isActive: boolean;
  categories: SessionCategorySummaryDto[];
}

export interface PersonalBestDto {
  category: SolveCategory;
  puzzle: Puzzle;
  solveCount: number;
  dnfCount: number;
  bestMs: number | null;
  meanMs: number | null;
  bestAo5: StatValue;
  bestAo12: StatValue;
}

export interface RecordDelta {
  label: "PB" | "AO5" | "AO12";
  deltaMs: number;
}

export interface TimerSettingsDto {
  inspectionEnabled: boolean;
  hideTimer: boolean;
  animationsEnabled: boolean;
}

export interface BootstrapDto {
  me: MeDto;
  currentSession: CurrentSessionDto | null;
  solves: SolveDto[];
}

export interface SessionDetailDto {
  session: SessionSummaryDto;
  solves: SolveDto[];
}

export interface AuthResponseDto {
  me: MeDto;
  importedGuestSolves: boolean;
}

export interface SavedExampleDto {
  id: string;
  name: string;
  scramble: string;
  solution: string;
  facelets: Facelets;
  createdAt: number;
}

export interface SessionResetResponseDto {
  currentSession: CurrentSessionDto;
  solves: SolveDto[];
}

export type StatValue = number | "dnf" | null;

export interface StatsDto {
  ao5: StatValue;
  ao12: StatValue;
  bestAo5: StatValue;
  bestAo12: StatValue;
  mean: StatValue;
  best: StatValue;
  worst: StatValue;
  validCount: number;
  dnfCount: number;
}

export interface ApiErrorBody {
  error: string;
}
