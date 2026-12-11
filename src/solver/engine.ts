import min2phase from "min2phase.js";
import {
  applyScramble,
  faceletsToFaceletString,
  invertAlgorithm,
  isSolvedFacelets,
  faceletStringToFacelets,
  validateFaceletString,
} from "../../shared/cube";

export interface SolverResult {
  solution: string;
  scramble: string;
  solutionMoves: number;
  scrambleMoves: number;
  alreadySolved: boolean;
}

let initialized = false;

function normalizeAlgorithm(algorithm: string): string {
  return algorithm.trim().replace(/\s+/g, " ");
}

function moveCount(algorithm: string): number {
  return algorithm.trim() ? algorithm.trim().split(/\s+/).length : 0;
}

export function initializeSolver(): void {
  if (initialized) return;
  min2phase.initFull();
  initialized = true;
}

export function solveFaceletString(faceletString: string): SolverResult {
  const validationError = validateFaceletString(faceletString);
  if (validationError) throw new Error(validationError);

  if (isSolvedFacelets(faceletStringToFacelets(faceletString))) {
    return {
      solution: "",
      scramble: "",
      solutionMoves: 0,
      scrambleMoves: 0,
      alreadySolved: true,
    };
  }

  initializeSolver();

  let rawSolution: string;
  try {
    rawSolution = min2phase.solve(faceletString);
  } catch {
    throw new Error("This is not a solvable 3x3 state. Check the corner and edge colours.");
  }

  const solution = normalizeAlgorithm(rawSolution);
  if (!solution) {
    throw new Error("This is not a solvable 3x3 state. Check the corner and edge colours.");
  }

  const scramble = invertAlgorithm(solution);
  const rebuilt = faceletsToFaceletString(applyScramble(scramble));
  if (rebuilt !== faceletString) {
    throw new Error("This is not a solvable 3x3 state. Check the corner and edge colours.");
  }

  return {
    solution,
    scramble,
    solutionMoves: moveCount(solution),
    scrambleMoves: moveCount(scramble),
    alreadySolved: false,
  };
}
