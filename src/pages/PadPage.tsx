import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api";
import { padWebSocketUrl } from "../lib/usePadDisplay";
import type {
  PadJoinDto,
  PadServerMessage,
  PadSide,
  PadSnapshot,
} from "../../shared/pad";
import { Spinner } from "../components/icons";

function phaseMessage(side: PadSide, connected: boolean, snapshot: PadSnapshot | null): string {
  if (!connected) return "Reconnecting to timer…";
  if (!snapshot?.displayConnected) return "Waiting for the timer screen…";
  const padCount = Number(snapshot.connected.left) + Number(snapshot.connected.right);
  const singlePad = padCount === 1;
  const sideName = side === "left" ? "Left" : "Right";
  switch (snapshot.phase) {
    case "inspection":
      return singlePad
        ? "Inspection — hold the pad to start the solve"
        : "Inspection running";
    case "holding":
      return singlePad ? "Keep holding…" : "Keep both hands on both pads…";
    case "ready":
      return singlePad ? "Ready — lift to start" : "Ready — lift both hands to start";
    case "running":
      return singlePad
        ? "Running — tap your pad to stop"
        : "Running — touch either pad to stop";
    case "result":
      return singlePad
        ? "Stopped — lift your hand to reset"
        : "Stopped — release both pads to reset";
    default:
      return singlePad
        ? `${sideName} pad — hold to arm, lift to start`
        : `${sideName} pad — place both hands on both pads`;
  }
}

export function PadPage() {
  const [searchParams] = useSearchParams();
  const queryCode = (searchParams.get("code") ?? "").trim().toUpperCase();
  const rawSide = searchParams.get("side");
  const querySide: PadSide | "" =
    rawSide === "left" || rawSide === "right" ? rawSide : "";

  const [code, setCode] = useState(queryCode);
  const [side, setSide] = useState<PadSide | "">(querySide);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<PadJoinDto | null>(null);
  const [snapshot, setSnapshot] = useState<PadSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [pressed, setPressed] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const pointersRef = useRef<Set<number>>(new Set());
  const downRef = useRef(false);
  const autoJoinedRef = useRef(false);
  const lastPhaseRef = useRef<string | null>(null);

  const sendDown = useCallback((down: boolean) => {
    if (downRef.current === down) return;
    downRef.current = down;
    setPressed(down);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "pad-state", down }));
    }
  }, []);

  const join = useCallback(async (joinCode: string, joinSide: PadSide) => {
    const trimmed = joinCode.trim().toUpperCase();
    if (!trimmed) {
      setError("Enter the pairing code.");
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const joined = await api.joinPadRoom({ code: trimmed, side: joinSide });
      setSession(joined);
      setSide(joined.side);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join that room.");
    } finally {
      setJoining(false);
    }
  }, []);

  useEffect(() => {
    if (autoJoinedRef.current) return;
    if (!queryCode || !querySide) return;
    autoJoinedRef.current = true;
    void join(queryCode, querySide);
  }, [join, queryCode, querySide]);

  useEffect(() => {
    if (!session) return;
    let closed = false;
    let retryTimer: number | null = null;
    let attempts = 0;

    const open = () => {
      if (closed) return;
      const ws = new WebSocket(padWebSocketUrl(session.roomId, session.padToken));
      wsRef.current = ws;
      ws.onopen = () => {
        attempts = 0;
        setConnected(true);
        if (downRef.current) {
          ws.send(JSON.stringify({ type: "pad-state", down: true }));
        }
      };
      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data)) as PadServerMessage;
          if (message.type === "snapshot") setSnapshot(message.snapshot);
        } catch {
          // Ignore malformed server frames.
        }
      };
      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        setConnected(false);
        pointersRef.current.clear();
        downRef.current = false;
        setPressed(false);
        if (closed) return;
        attempts += 1;
        retryTimer = window.setTimeout(open, Math.min(1000 * attempts, 3000));
      };
      ws.onerror = () => {
        // Close event handles retry.
      };
    };

    open();
    return () => {
      closed = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      wsRef.current?.close();
      wsRef.current = null;
      setConnected(false);
      pointersRef.current.clear();
      downRef.current = false;
    };
  }, [session]);

  useEffect(() => {
    const phase = snapshot?.phase ?? null;
    if (!phase || lastPhaseRef.current === phase) return;
    lastPhaseRef.current = phase;
    if ("vibrate" in navigator) {
      if (phase === "ready") navigator.vibrate([25, 40, 25]);
      else if (phase === "running" || phase === "result") navigator.vibrate(30);
    }
  }, [snapshot?.phase]);

  useEffect(() => {
    type WakeLockSentinel = { release(): Promise<void> };
    const nav = navigator as Navigator & {
      wakeLock?: { request(type: "screen"): Promise<WakeLockSentinel> };
    };
    let sentinel: WakeLockSentinel | null = null;
    const acquire = () => {
      nav.wakeLock
        ?.request("screen")
        .then((lock) => {
          sentinel = lock;
        })
        .catch(() => {});
    };
    void acquire();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      void sentinel?.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!session) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort.
    }
    pointersRef.current.add(event.pointerId);
    if (connected && snapshot?.displayConnected) sendDown(true);
  };

  const releasePointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size === 0) sendDown(false);
  };

  const leavePad = () => {
    sendDown(false);
    setSession(null);
    setSnapshot(null);
    setError(null);
  };

  if (!session) {
    const submit = (event: FormEvent) => {
      event.preventDefault();
      if (!side) {
        setError("Choose Left or Right pad.");
        return;
      }
      void join(code, side);
    };
    return (
      <div className="pad-join-page">
        <form className="pad-join-card" onSubmit={submit}>
          <div className="eyebrow">Qbik phone pad</div>
          <h1>Join a timer room</h1>
          <p>Enter the pairing code shown on the timer screen, then choose this phone's side.</p>
          <label className="pad-join-field">
            <span>Pairing code</span>
            <input
              value={code}
              onChange={(event) =>
                setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))
              }
              placeholder="ABC123"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={6}
            />
          </label>
          <div className="pad-side-choice" role="group" aria-label="Pad side">
            {(["left", "right"] as PadSide[]).map((option) => (
              <button
                key={option}
                type="button"
                className={`pad-side-button pad-side-button--${option}${
                  side === option ? " is-selected" : ""
                }`}
                aria-pressed={side === option}
                onClick={() => setSide(option)}
              >
                {option === "left" ? "Left pad" : "Right pad"}
              </button>
            ))}
          </div>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="btn btn--accent" disabled={joining || !code || !side}>
            {joining ? <Spinner small /> : null}
            {joining ? "Joining…" : "Join room"}
          </button>
        </form>
      </div>
    );
  }

  const activeSide = session.side;
  const phase = snapshot?.phase ?? "idle";
  const message = phaseMessage(activeSide, connected, snapshot);
  const readyToPress = connected && Boolean(snapshot?.displayConnected);

  return (
    <div
      className={`pad-page pad-page--${activeSide}${
        pressed ? " is-pressed" : ""
      } pad-page--phase-${phase}`}
    >
      <div className="pad-topbar">
        <div className="pad-identity">
          <span className={`pad-side-dot pad-side-dot--${activeSide}`} />
          <strong>Qbik</strong>
          <span>{activeSide === "left" ? "Left pad" : "Right pad"}</span>
        </div>
        <div className="pad-status-row">
          <span className={`pad-connection${connected ? " is-on" : ""}`}>
            {connected ? "Connected" : "Connecting…"}
          </span>
          <button type="button" className="text-button text-button--muted" onClick={leavePad}>
            Leave
          </button>
        </div>
      </div>

      <div
        className={`pad-surface pad-surface--${activeSide}${
          pressed ? " is-pressed" : ""
        }`}
        onPointerDown={onPointerDown}
        onPointerUp={releasePointer}
        onPointerCancel={releasePointer}
        onLostPointerCapture={releasePointer}
        onContextMenu={(event) => event.preventDefault()}
        role="button"
        aria-label={`${activeSide === "left" ? "Left" : "Right"} phone pad. ${
          readyToPress ? "Press and hold with both phones." : message
        }`}
      >
        <div className="pad-phase-label">{phase.toUpperCase()}</div>
        <div className="pad-phase-message">{message}</div>
        {activeSide === "left" ? (
          <div className="pad-code-hint">Room {code || queryCode}</div>
        ) : null}
      </div>
    </div>
  );
}
