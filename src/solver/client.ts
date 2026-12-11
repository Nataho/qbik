import type { SolverResult } from "./engine";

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

interface BaseResponse {
  id: number;
}

interface ReadyResponse extends BaseResponse {
  type: "ready";
}

interface SolvedResponse extends BaseResponse, SolverResult {
  type: "solved";
}

interface ErrorResponse extends BaseResponse {
  type: "error";
  error: string;
}

type SolverResponse = ReadyResponse | SolvedResponse | ErrorResponse;

interface PendingRequest {
  resolve(response: SolverResponse): void;
  reject(error: Error): void;
  timer: number;
}

const REQUEST_TIMEOUT = 60_000;

class SolverClient {
  private worker: Worker | null = null;
  private pending = new Map<number, PendingRequest>();
  private nextId = 1;
  private ready = false;
  private warmupPromise: Promise<void> | null = null;

  warmup(): Promise<void> {
    if (this.ready) return Promise.resolve();
    if (this.warmupPromise) return this.warmupPromise;

    try {
      this.warmupPromise = this.request({ type: "warmup" })
        .then(() => {
          this.ready = true;
        })
        .catch((error) => {
          this.warmupPromise = null;
          this.ready = false;
          throw error;
        });
    } catch (error) {
      return Promise.reject(error);
    }

    return this.warmupPromise;
  }

  async solve(facelets: string): Promise<SolverResult> {
    const response = await this.request({ type: "solve", facelets });
    if (response.type !== "solved") {
      throw new Error("The solver returned an unexpected response.");
    }
    const {
      solution,
      scramble,
      solutionMoves,
      scrambleMoves,
      alreadySolved,
    } = response;
    return { solution, scramble, solutionMoves, scrambleMoves, alreadySolved };
  }

  private request(message: { type: "warmup" } | { type: "solve"; facelets: string }): Promise<SolverResponse> {
    const worker = this.ensureWorker();
    const id = this.nextId++;
    const request: SolverRequest = { id, ...message };

    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("The solver took too long. Try again."));
      }, REQUEST_TIMEOUT);

      this.pending.set(id, { resolve, reject, timer });
      try {
        worker.postMessage(request);
      } catch (error) {
        window.clearTimeout(timer);
        this.pending.delete(id);
        reject(error instanceof Error ? error : new Error("Could not start the solver."));
      }
    });
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    if (typeof Worker === "undefined") {
      throw new Error("This browser does not support Web Workers.");
    }

    const worker = new Worker(new URL("./solver.worker.ts", import.meta.url), {
      type: "module",
    });

    worker.onmessage = (event: MessageEvent<SolverResponse>) => {
      const response = event.data;
      const pending = this.pending.get(response.id);
      if (!pending) return;
      window.clearTimeout(pending.timer);
      this.pending.delete(response.id);
      if (response.type === "error") {
        pending.reject(new Error(response.error));
      } else {
        pending.resolve(response);
      }
    };

    worker.onerror = (event) => {
      const error = new Error(event.message || "The solver crashed.");
      this.failAll(error);
      this.worker?.terminate();
      this.worker = null;
      this.ready = false;
      this.warmupPromise = null;
    };

    this.worker = worker;
    return worker;
  }

  private failAll(error: Error): void {
    for (const pending of this.pending.values()) {
      window.clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }
}

export const solverClient = new SolverClient();
