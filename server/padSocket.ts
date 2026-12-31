import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import type { PadClientMessage, PadDisplayPhase, PadSide, PadSnapshot } from "../shared/pad";
import type { PadRoomManager } from "./padRooms";

interface PadConnection {
  ws: WebSocket;
  roomId: string;
  role: "display" | "pad";
  side?: PadSide;
}

const PHASES: PadDisplayPhase[] = [
  "idle",
  "holding",
  "ready",
  "running",
  "result",
  "inspection",
];

function send(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
}

type UpgradeServer = {
  on(
    event: "upgrade",
    listener: (request: IncomingMessage, socket: Duplex, head: Buffer) => void,
  ): unknown;
  off(
    event: "upgrade",
    listener: (request: IncomingMessage, socket: Duplex, head: Buffer) => void,
  ): unknown;
};

export function attachPadWebSocket(
  server: UpgradeServer,
  rooms: PadRoomManager,
  basePath: string,
): () => void {
  const wss = new WebSocketServer({ noServer: true });
  const connections = new Map<string, Set<PadConnection>>();
  const padBySide = new Map<string, PadConnection>();

  const broadcast = (roomId: string, snapshot: PadSnapshot) => {
    for (const connection of connections.get(roomId) ?? []) {
      send(connection.ws, { type: "snapshot", snapshot });
    }
  };

  const removeFromRoom = (connection: PadConnection) => {
    const set = connections.get(connection.roomId);
    if (!set) return;
    set.delete(connection);
    if (set.size === 0) connections.delete(connection.roomId);
  };

  const closeConnection = (connection: PadConnection, code = 1000, reason = "") => {
    try {
      connection.ws.close(code, reason);
    } catch {
      // Socket is already closing.
    }
  };

  const closeRoomConnections = (roomId: string) => {
    for (const connection of [...(connections.get(roomId) ?? [])]) {
      removeFromRoom(connection);
      closeConnection(connection, 4000, "Room closed");
    }
  };

  rooms.onRoomRemoved = (roomId) => {
    for (const key of [...padBySide.keys()]) {
      if (key.startsWith(`${roomId}:`)) padBySide.delete(key);
    }
    closeRoomConnections(roomId);
  };

  const handleConnection = (
    ws: WebSocket,
    roomId: string,
    role: "display" | "pad",
    side?: PadSide,
  ) => {
    const connection: PadConnection = { ws, roomId, role, side };
    let set = connections.get(roomId);
    if (!set) {
      set = new Set();
      connections.set(roomId, set);
    }
    set.add(connection);

    if (role === "pad" && side) {
      const key = `${roomId}:${side}`;
      const old = padBySide.get(key);
      if (old && old !== connection) {
        removeFromRoom(old);
        closeConnection(old, 4000, "Replaced by a new connection");
      }
      padBySide.set(key, connection);
    }

    const connectedNow = rooms.setConnected(roomId, role, side, true, Date.now());
    if (connectedNow) broadcast(roomId, connectedNow);
    const initial = rooms.getSnapshot(roomId, Date.now());
    if (initial) send(ws, { type: "snapshot", snapshot: initial });

    ws.on("message", (raw) => {
      let message: PadClientMessage;
      try {
        message = JSON.parse(String(raw)) as PadClientMessage;
      } catch {
        return;
      }
      if (!message || typeof message !== "object") return;

      if (role === "pad" && side) {
        const key = `${roomId}:${side}`;
        if (padBySide.get(key) !== connection) return;
        if (message.type === "pad-state" && typeof message.down === "boolean") {
          const snapshot = rooms.setPad(roomId, side, message.down, Date.now());
          if (snapshot) broadcast(roomId, snapshot);
        }
        return;
      }

      if (
        message.type === "phase" &&
        PHASES.includes(message.phase)
      ) {
        const snapshot = rooms.setPhase(roomId, message.phase, Date.now());
        if (snapshot) broadcast(roomId, snapshot);
      }
    });

    ws.on("close", () => {
      removeFromRoom(connection);
      if (role === "pad" && side) {
        const key = `${roomId}:${side}`;
        if (padBySide.get(key) === connection) {
          padBySide.delete(key);
          const snapshot = rooms.setConnected(roomId, role, side, false, Date.now());
          if (snapshot) broadcast(roomId, snapshot);
        }
      } else if (role === "display") {
        const snapshot = rooms.setConnected(roomId, role, undefined, false, Date.now());
        if (snapshot) broadcast(roomId, snapshot);
      }
    });

    ws.on("error", () => {
      // Close events handle cleanup.
    });
  };

  const onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    let pathname = "";
    try {
      pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (basePath && pathname.startsWith(`${basePath}/`)) {
      pathname = pathname.slice(basePath.length);
    }
    if (pathname !== "/api/pads/ws") {
      socket.destroy();
      return;
    }
    const url = new URL(request.url ?? "/", "http://localhost");
    const roomId = url.searchParams.get("room") ?? "";
    const token = url.searchParams.get("token") ?? "";
    const auth = rooms.connect(roomId, token, Date.now());
    if (!auth) {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      handleConnection(ws, roomId, auth.role, auth.side);
    });
  };

  server.on("upgrade", onUpgrade);
  const cleanupTimer = setInterval(() => {
    rooms.cleanupExpired(Date.now());
  }, 60 * 1000);
  cleanupTimer.unref();

  return () => {
    clearInterval(cleanupTimer);
    server.off("upgrade", onUpgrade);
    for (const connectionSet of connections.values()) {
      for (const connection of connectionSet) closeConnection(connection);
    }
    wss.close();
  };
}
