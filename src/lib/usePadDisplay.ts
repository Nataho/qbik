import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { getBasePath } from "./basePath";
import type {
  PadDisplayPhase,
  PadRoomDto,
  PadServerMessage,
  PadSnapshot,
} from "../../shared/pad";

export const OFFLINE_PAD_SNAPSHOT: PadSnapshot = {
  leftDown: false,
  rightDown: false,
  connected: { left: false, right: false },
  displayConnected: false,
  phase: "idle",
  updatedAt: 0,
};

export function padWebSocketUrl(roomId: string, token: string): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const base = getBasePath();
  return `${protocol}//${window.location.host}${base}/api/pads/ws?room=${encodeURIComponent(
    roomId,
  )}&token=${encodeURIComponent(token)}`;
}

export function usePadDisplay() {
  const [room, setRoom] = useState<PadRoomDto | null>(null);
  const [snapshot, setSnapshot] = useState<PadSnapshot>(OFFLINE_PAD_SNAPSHOT);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const roomRef = useRef<PadRoomDto | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const phaseRef = useRef<PadDisplayPhase>("idle");

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    return () => {
      const current = roomRef.current;
      if (current) void api.closePadRoom(current.roomId).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!room) return;
    let closed = false;
    let retryTimer: number | null = null;
    let attempts = 0;

    const open = () => {
      if (closed) return;
      const ws = new WebSocket(padWebSocketUrl(room.roomId, room.displayToken));
      wsRef.current = ws;
      ws.onopen = () => {
        attempts = 0;
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "phase", phase: phaseRef.current }));
        }
      };
      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data)) as PadServerMessage;
          if (message.type === "snapshot") setSnapshot(message.snapshot);
          else if (message.type === "error") setError(message.error);
        } catch {
          // Ignore malformed server frames.
        }
      };
      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (closed) return;
        attempts += 1;
        if (attempts <= 8) {
          retryTimer = window.setTimeout(open, Math.min(1000 * attempts, 5000));
        } else {
          setError("Lost connection to the timer room.");
        }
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
    };
  }, [room?.roomId, room?.displayToken]);

  const createRoom = useCallback(async () => {
    if (roomRef.current) return;
    setCreating(true);
    setError(null);
    try {
      const created = await api.createPadRoom();
      setRoom(created);
      setSnapshot(OFFLINE_PAD_SNAPSHOT);
      phaseRef.current = "idle";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create a pairing room.");
    } finally {
      setCreating(false);
    }
  }, []);

  const sendPhase = useCallback((phase: PadDisplayPhase) => {
    phaseRef.current = phase;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "phase", phase }));
    }
  }, []);

  const disconnect = useCallback(async () => {
    const current = roomRef.current;
    setRoom(null);
    setSnapshot(OFFLINE_PAD_SNAPSHOT);
    setError(null);
    phaseRef.current = "idle";
    if (current) {
      try {
        await api.closePadRoom(current.roomId);
      } catch {
        // The room also expires on its own.
      }
    }
  }, []);

  return {
    room,
    snapshot,
    creating,
    error,
    createRoom,
    disconnect,
    sendPhase,
  };
}
