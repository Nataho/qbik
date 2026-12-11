import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { formatTime } from "../../shared/time";

type Phase = "idle" | "holding" | "ready" | "running";

interface TimerProps {
  scramble: string | null;
  disabled: boolean;
  onSolve(rawMs: number, scramble: string): void;
  onRunningChange?(running: boolean): void;
  children?: ReactNode;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function hasOpenDialog(): boolean {
  return Boolean(document.querySelector("dialog[open]"));
}

const HOLD_MS = 500;

export function Timer({
  scramble,
  disabled,
  onSolve,
  onRunningChange,
  children,
}: TimerProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [hasResult, setHasResult] = useState(false);
  const digitsRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const phaseRef = useRef<Phase>("idle");
  const scrambleRef = useRef<string | null>(scramble);
  const disabledRef = useRef(disabled);
  const holdTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const activeScrambleRef = useRef<string | null>(null);
  const keyboardHeldRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const onSolveRef = useRef(onSolve);
  const runningCallbackRef = useRef(onRunningChange);

  useEffect(() => {
    scrambleRef.current = scramble;
    disabledRef.current = disabled;
  }, [scramble, disabled]);

  useEffect(() => {
    onSolveRef.current = onSolve;
    runningCallbackRef.current = onRunningChange;
  }, [onSolve, onRunningChange]);

  const setPhaseSafe = (next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  const writeDigits = (ms: number) => {
    if (!digitsRef.current) return;
    const text = formatTime(ms);
    digitsRef.current.textContent = text;
    digitsRef.current.classList.toggle("timer-digits--long", text.length > 5);
  };

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const cancelAnimation = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const setRunning = (running: boolean) => {
    runningCallbackRef.current?.(running);
  };

  const cancelHold = () => {
    clearHoldTimer();
    if (phaseRef.current === "holding" || phaseRef.current === "ready") {
      setPhaseSafe("idle");
      writeDigits(0);
    }
  };

  const beginHold = () => {
    if (disabledRef.current || !scrambleRef.current) return;
    if (phaseRef.current === "running") return;
    if (phaseRef.current === "holding" || phaseRef.current === "ready") return;

    setHasResult(false);
    writeDigits(0);
    setPhaseSafe("holding");
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      if (phaseRef.current === "holding") setPhaseSafe("ready");
    }, HOLD_MS);
  };

  const startTimer = () => {
    clearHoldTimer();
    activeScrambleRef.current = scrambleRef.current;
    setHasResult(false);
    setRunning(true);
    setPhaseSafe("running");
    startedAtRef.current = performance.now();
    writeDigits(0);

    const tick = () => {
      if (phaseRef.current !== "running") return;
      writeDigits(performance.now() - startedAtRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const stopTimer = () => {
    if (phaseRef.current !== "running") return;
    const elapsed = Math.max(0, Math.round(performance.now() - startedAtRef.current));
    cancelAnimation();
    setRunning(false);
    setPhaseSafe("idle");
    writeDigits(elapsed);
    setHasResult(true);
    const scrambleUsed = activeScrambleRef.current;
    activeScrambleRef.current = null;
    if (scrambleUsed) onSolveRef.current(elapsed, scrambleUsed);
  };

  const finishHold = () => {
    if (phaseRef.current === "ready") {
      startTimer();
    } else if (phaseRef.current === "holding") {
      cancelHold();
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return;
      if (isTypingTarget(event.target) || hasOpenDialog()) return;
      event.preventDefault();

      if (disabledRef.current || !scrambleRef.current) return;

      if (phaseRef.current === "running") {
        keyboardHeldRef.current = true;
        stopTimer();
        return;
      }
      if (phaseRef.current === "idle") {
        keyboardHeldRef.current = true;
        beginHold();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      if (!keyboardHeldRef.current) return;
      keyboardHeldRef.current = false;
      finishHold();
    };

    const onBlur = () => {
      keyboardHeldRef.current = false;
      pointerIdRef.current = null;
      if (phaseRef.current === "holding" || phaseRef.current === "ready") cancelHold();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  });

  useEffect(() => {
    if (disabled && (phaseRef.current === "holding" || phaseRef.current === "ready")) {
      cancelHold();
    }
  }, [disabled]);

  useEffect(() => {
    if (!scramble && (phaseRef.current === "holding" || phaseRef.current === "ready")) {
      cancelHold();
    }
  }, [scramble]);

  useEffect(() => {
    return () => {
      clearHoldTimer();
      cancelAnimation();
    };
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("button, a, input, textarea, select")) {
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (disabledRef.current || !scrambleRef.current) return;
    if (phaseRef.current === "holding" || phaseRef.current === "ready") return;
    event.preventDefault();

    if (phaseRef.current === "running") {
      stopTimer();
      return;
    }

    pointerIdRef.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort.
    }
    beginHold();
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== event.pointerId) return;
    pointerIdRef.current = null;
    finishHold();
  };

  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== event.pointerId) return;
    pointerIdRef.current = null;
    cancelHold();
  };

  const status =
    disabled || !scramble
      ? "Waiting for a scramble"
      : phase === "holding"
        ? "Keep holding…"
        : phase === "ready"
          ? "Release to start"
          : phase === "running"
            ? "Tap or press Space to stop"
            : hasResult
              ? "Hold to start the next solve"
              : "Hold Space or press and hold";

  return (
    <div
      ref={stageRef}
      className={`timer-stage timer-stage--${phase}${hasResult ? " timer-stage--result" : ""}`}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
      aria-label="Speedcubing timer. Hold Space or press and hold to start, then tap or press Space to stop."
    >
      <div className="timer-main">
        <div className="timer-digits" ref={digitsRef} aria-hidden="true">
          0.00
        </div>
        <div className="timer-status" aria-live="polite">
          {status}
        </div>
        {children}
      </div>
    </div>
  );
}
