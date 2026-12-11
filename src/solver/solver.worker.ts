import { initializeSolver, solveFaceletString } from "./engine";

interface WarmupRequest {
  id: number;
  type: "warmup";
}

interface SolveRequest {
  id: number;
  type: "solve";
  facelets: string;
}

type SolverRequest = WarmupRequest | SolveRequest;

interface WarmupResponse {
  id: number;
  type: "ready";
}

interface SolveResponse {
  id: number;
  type: "solved";
  solution: string;
  scramble: string;
  solutionMoves: number;
  scrambleMoves: number;
  alreadySolved: boolean;
}

interface ErrorResponse {
  id: number;
  type: "error";
  error: string;
}

type SolverResponse = WarmupResponse | SolveResponse | ErrorResponse;

interface WorkerContext {
  onmessage: ((event: MessageEvent<SolverRequest>) => void) | null;
  postMessage(message: SolverResponse): void;
}

const context = self as unknown as WorkerContext;

context.onmessage = (event) => {
  const request = event.data;
  try {
    if (request.type === "warmup") {
      initializeSolver();
      context.postMessage({ id: request.id, type: "ready" });
      return;
    }

    const result = solveFaceletString(request.facelets);
    context.postMessage({
      id: request.id,
      type: "solved",
      solution: result.solution,
      scramble: result.scramble,
      solutionMoves: result.solutionMoves,
      scrambleMoves: result.scrambleMoves,
      alreadySolved: result.alreadySolved,
    });
  } catch (error) {
    context.postMessage({
      id: request.id,
      type: "error",
      error: error instanceof Error ? error.message : "The solver failed.",
    });
  }
};
