import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  INSPECTION_DNF_MS,
  INSPECTION_MS,
  inspectionPenalty,
  inspectionRemainingSeconds,
} from "../../shared/inspection";
import { formatTime } from "../../shared/time";
import type { PadDisplayPhase } from "../../shared/pad";
import type { Penalty, RecordDelta } from "../../shared/types";

type Phase = "idle" | "holding" | "ready" | "running";
type HoldAction = "inspection" | "solve";
type InspectionStatus = "inspection" | "plus2" | "dnf";

interface TimerProps {
  scramble: string | null;
  disabled: boolean;
  inspectionEnabled: boolean;
  hideTimer: boolean;
  pbHighlight?: boolean;
  recordDeltas?: RecordDelta[];
  padMode?: boolean;
  padLeftDown?: boolean;
  padRightDown?: boolean;
  padLeftConnected?: boolean;
  padRightConnected?: boolean;
  onPadPhaseChange?(phase: PadDisplayPhase): void;
  onSolve(rawMs: number, scramble: string, penalty: Penalty): void;
  onRunningChange?(running: boolean): void;
  children?: ReactNode;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(target.tagName);
}

function hasOpenDialog(): boolean {
  return Boolean(document.querySelector("dialog[open]"));
}

function inspectionStatusFor(elapsedMs: number): InspectionStatus {
  if (elapsedMs > INSPECTION_DNF_MS) return "dnf";
  if (elapsedMs > INSPECTION_MS) return "plus2";
  return "inspection";
}

const HOLD_MS = 500;

export function Timer({
  scramble,
  disabled,
  inspectionEnabled,
  hideTimer,
  pbHighlight = false,
  recordDeltas = [],
  padMode = false,
  padLeftDown = false,
  padRightDown = false,
  padLeftConnected = false,
  padRightConnected = false,
  onPadPhaseChange,
  onSolve,
  onRunningChange,
  children,
}: TimerProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [hasResult, setHasResult] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [inspectionStatus, setInspectionStatus] = useState<InspectionStatus>("inspection");
  const digitsRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const phaseRef = useRef<Phase>("idle");
  const scrambleRef = useRef<string | null>(scramble);
  const disabledRef = useRef(disabled);
  const holdTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const inspectionRafRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const inspectionStartedAtRef = useRef(0);
  const inspectingRef = useRef(false);
  const inspectionPenaltyRef = useRef<Penalty>("none");
  const holdActionRef = useRef<HoldAction>("solve");
  const activeScrambleRef = useRef<string | null>(null);
  const keyboardHeldRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const onSolveRef = useRef(onSolve);
  const runningCallbackRef = useRef(onRunningChange);
  const padPhaseCallbackRef = useRef(onPadPhaseChange);
  const padPrevBothRef = useRef(false);
  const padLockRef = useRef(false);

  useEffect(() => {
    scrambleRef.current = scramble;
    disabledRef.current = disabled;
  }, [scramble, disabled]);

  useEffect(() => {
    onSolveRef.current = onSolve;
    runningCallbackRef.current = onRunningChange;
    padPhaseCallbackRef.current = onPadPhaseChange;
  }, [onSolve, onRunningChange, onPadPhaseChange]);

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

  const writeInspection = (elapsedMs: number) => {
    if (!digitsRef.current) return;
    const text =
      elapsedMs > INSPECTION_DNF_MS
        ? "DNF"
        : elapsedMs > INSPECTION_MS
          ? "+2"
          : String(inspectionRemainingSeconds(elapsedMs));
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

  const cancelInspectionAnimation = () => {
    if (inspectionRafRef.current !== null) {
      cancelAnimationFrame(inspectionRafRef.current);
      inspectionRafRef.current = null;
    }
  };

  const setRunning = (running: boolean) => {
    runningCallbackRef.current?.(running);
  };

  const tickInspection = () => {
    if (!inspectingRef.current) return;
    const elapsed = performance.now() - inspectionStartedAtRef.current;
    writeInspection(elapsed);
    const nextStatus = inspectionStatusFor(elapsed);
    setInspectionStatus((current) => (current === nextStatus ? current : nextStatus));
    inspectionRafRef.current = requestAnimationFrame(tickInspection);
  };

  const startInspection = () => {
    clearHoldTimer();
    setHasResult(false);
    setInspectionStatus("inspection");
    inspectionStartedAtRef.current = performance.now();
    inspectionPenaltyRef.current = "none";
    inspectingRef.current = true;
    setInspecting(true);
    setPhaseSafe("idle");
    writeInspection(0);
    setRunning(true);
    cancelInspectionAnimation();
    inspectionRafRef.current = requestAnimationFrame(tickInspection);
  };

  const cancelInspection = () => {
    if (!inspectingRef.current) return;
    clearHoldTimer();
    inspectingRef.current = false;
    setInspecting(false);
    cancelInspectionAnimation();
    setInspectionStatus("inspection");
    inspectionPenaltyRef.current = "none";
    setRunning(false);
    setPhaseSafe("idle");
    setHasResult(false);
    writeDigits(0);
  };

  const cancelHold = () => {
    clearHoldTimer();
    if (phaseRef.current === "holding" || phaseRef.current === "ready") {
      setPhaseSafe("idle");
      if (!inspectingRef.current) writeDigits(0);
    }
  };

  const beginHold = () => {
    if (disabledRef.current || !scrambleRef.current) return;
    if (phaseRef.current === "running") return;
    if (phaseRef.current === "holding" || phaseRef.current === "ready") return;

    holdActionRef.current =
      inspectingRef.current || !inspectionEnabled ? "solve" : "inspection";
    setHasResult(false);
    if (!inspectingRef.current) writeDigits(0);
    setPhaseSafe("holding");
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      if (phaseRef.current === "holding") setPhaseSafe("ready");
    }, HOLD_MS);
  };

  const startTimer = () => {
    clearHoldTimer();
    const penalty = inspectingRef.current
      ? inspectionPenalty(performance.now() - inspectionStartedAtRef.current)
      : "none";
    inspectionPenaltyRef.current = penalty;
    if (inspectingRef.current) {
      inspectingRef.current = false;
      setInspecting(false);
      cancelInspectionAnimation();
    }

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
    const penalty = inspectionPenaltyRef.current;
    activeScrambleRef.current = null;
    inspectionPenaltyRef.current = "none";
    if (scrambleUsed) onSolveRef.current(elapsed, scrambleUsed, penalty);
  };

  const finishHold = () => {
    if (phaseRef.current === "ready") {
      if (holdActionRef.current === "inspection") startInspection();
      else startTimer();
    } else if (phaseRef.current === "holding") {
      cancelHold();
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Escape") {
        if (inspectingRef.current) {
          event.preventDefault();
          cancelInspection();
        } else if (phaseRef.current === "holding" || phaseRef.current === "ready") {
          event.preventDefault();
          cancelHold();
        }
        return;
      }
      if (padMode) return;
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
    if (disabled || !scramble) {
      if (inspectingRef.current) cancelInspection();
      if (phaseRef.current === "holding" || phaseRef.current === "ready") cancelHold();
    }
  }, [disabled, scramble]);

  const abortPadRun = () => {
    if (phaseRef.current !== "running") return;
    cancelAnimation();
    setRunning(false);
    setPhaseSafe("idle");
    writeDigits(0);
    setHasResult(false);
    activeScrambleRef.current = null;
    inspectionPenaltyRef.current = "none";
    padLockRef.current = true;
  };

  useEffect(() => {
    if (!padMode) {
      padPrevBothRef.current = false;
      padLockRef.current = false;
      if (phaseRef.current === "running") abortPadRun();
      return;
    }
    const left = Boolean(padLeftConnected && padLeftDown);
    const right = Boolean(padRightConnected && padRightDown);
    const padCount = Number(padLeftConnected) + Number(padRightConnected);
    const singlePad = padCount === 1;
    if (padCount === 2 && inspectingRef.current) cancelInspection();
    const pressed = singlePad ? left || right : left && right;
    const prev = padPrevBothRef.current;
    padPrevBothRef.current = pressed;

    if (padCount === 0) {
      if (phaseRef.current === "holding" || phaseRef.current === "ready") cancelHold();
      if (phaseRef.current === "running") abortPadRun();
      return;
    }

    if (padLockRef.current) {
      if (!left && !right) padLockRef.current = false;
      return;
    }

    if (phaseRef.current === "running") {
      if (left || right) {
        padLockRef.current = true;
        stopTimer();
      }
      return;
    }

    if (pressed && !prev) {
      beginHold();
    } else if (!pressed && prev) {
      if (phaseRef.current === "ready") finishHold();
      else if (phaseRef.current === "holding") cancelHold();
    }
  }, [
    padMode,
    padLeftDown,
    padRightDown,
    padLeftConnected,
    padRightConnected,
  ]);

  const padPhase: PadDisplayPhase =
    phase === "holding"
      ? "holding"
      : phase === "ready"
        ? "ready"
        : phase === "running"
          ? "running"
          : inspecting
            ? "inspection"
            : hasResult
              ? "result"
              : "idle";

  useEffect(() => {
    if (padMode) padPhaseCallbackRef.current?.(padPhase);
  }, [padMode, padPhase]);

  useEffect(() => {
    return () => {
      clearHoldTimer();
      cancelAnimation();
      cancelInspectionAnimation();
    };
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (padMode) return;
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

  const showPb = pbHighlight && hasResult && !inspecting;
  const padCount = Number(padLeftConnected) + Number(padRightConnected);
  const singlePad = padCount === 1;
  const status = padMode
    ? showPb
      ? singlePad
        ? inspectionEnabled
          ? "New personal best · hold the pad to start inspection"
          : "New personal best · hold the pad to start the next solve"
        : "New personal best · place both hands on the pads"
      : disabled || !scramble
        ? "Waiting for a scramble"
        : padCount === 0
          ? "Connect a phone pad"
          : singlePad
            ? phase === "running"
              ? hideTimer
                ? "Solving · timer hidden · tap the pad to stop"
                : "Tap the pad to stop"
              : inspecting
                ? phase === "holding"
                  ? "Keep holding…"
                  : phase === "ready"
                    ? "Lift to start the solve"
                    : inspectionStatus === "dnf"
                      ? "Inspection over · DNF · hold to start"
                      : inspectionStatus === "plus2"
                        ? "Inspection over · +2 · hold to start"
                        : "Inspection · hold to start the solve"
                : phase === "holding"
                  ? "Keep holding…"
                  : phase === "ready"
                    ? holdActionRef.current === "inspection"
                      ? "Lift to start inspection"
                      : "Lift to start"
                    : hasResult
                      ? inspectionEnabled
                        ? "Hold the pad to start inspection"
                        : "Hold the pad to start the next solve"
                      : inspectionEnabled
                        ? "Hold the pad to start inspection"
                        : "Hold the pad to start"
            : phase === "running"
              ? hideTimer
                ? "Solving · timer hidden · touch either pad"
                : "Touch either pad to stop"
              : phase === "holding"
                ? "Keep holding both pads…"
                : phase === "ready"
                  ? "Lift both hands to start"
                  : hasResult
                    ? "Place both hands on the pads"
                    : "Place both hands on the pads"
    : showPb
      ? inspectionEnabled
        ? "New personal best · hold to start inspection"
        : "New personal best · hold to start the next solve"
      : disabled || !scramble
      ? "Waiting for a scramble"
      : phase === "running"
        ? hideTimer
          ? "Solving · timer hidden · tap to stop"
          : "Tap or press Space to stop"
        : inspecting
          ? phase === "holding"
            ? "Keep holding…"
            : phase === "ready"
              ? "Release to start the solve"
              : inspectionStatus === "dnf"
                ? "Inspection over · DNF · hold to start"
                : inspectionStatus === "plus2"
                  ? "Inspection over · +2 · hold to start"
                  : "Inspection · hold to start the solve"
          : phase === "holding"
            ? "Keep holding…"
            : phase === "ready"
              ? holdActionRef.current === "inspection"
                ? "Release to start inspection"
                : "Release to start"
              : hasResult
                ? inspectionEnabled
                  ? "Hold to start inspection"
                  : "Hold to start the next solve"
                : inspectionEnabled
                  ? "Hold to start inspection"
                  : "Hold Space or press and hold";

  return (
    <div
      ref={stageRef}
      className={`timer-stage timer-stage--${phase}${hasResult ? " timer-stage--result" : ""}${
        showPb ? " timer-stage--pb" : ""
      }`}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
      aria-label="Speedcubing timer. Hold Space or press and hold to start, then tap or press Space to stop."
    >
      <div className="timer-main">
        <div
          className={`timer-digits${hideTimer && phase === "running" ? " timer-digits--hidden" : ""}`}
          ref={digitsRef}
          aria-hidden="true"
        >
          0.00
        </div>
        <div className="timer-status" aria-live="polite">
          {status}
        </div>
        {hasResult && !inspecting && recordDeltas.length > 0 ? (
          <div className="timer-records" aria-live="polite">
            {recordDeltas.map((delta) => (
              <span
                key={delta.label}
                className={`timer-record timer-record--${delta.label.toLowerCase()}`}
                title={`${formatTime(delta.deltaMs)} faster than the previous ${delta.label} record`}
              >
                New {delta.label} <strong>−{formatTime(delta.deltaMs)}</strong>
              </span>
            ))}
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}
