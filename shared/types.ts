export type Penalty = "none" | "plus2" | "dnf";

export interface SolveDto {
  id: string;
  sessionId: string;
  scramble: string;
  rawMs: number;
  penalty: Penalty;
  createdAt: number;
  updatedAt: number;
}

export type FaceName = "U" | "R" | "F" | "D" | "L" | "B";

export type Facelets = Record<FaceName, string[]>;

export interface ScrambleDto {
  scramble: string;
  facelets: Facelets;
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
  startedAt: number;
  solveCount: number;
}

export interface SessionSummaryDto {
  id: string;
  name: string;
  startedAt: number;
  endedAt: number | null;
  solveCount: number;
  dnfCount: number;
  bestMs: number | null;
  meanMs: number | null;
  isActive: boolean;
}

export interface BootstrapDto {
  me: MeDto;
  currentSession: CurrentSessionDto;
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
  mean: StatValue;
  best: StatValue;
  worst: StatValue;
  validCount: number;
  dnfCount: number;
}

export interface ApiErrorBody {
  error: string;
}
