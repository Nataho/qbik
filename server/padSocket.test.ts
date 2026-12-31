import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "vitest";
import { WebSocket } from "ws";
import { PadRoomManager } from "./padRooms";
import { attachPadWebSocket } from "./padSocket";

interface TestClient {
  ws: WebSocket;
  next(predicate: (message: Record<string, unknown>) => boolean): Promise<Record<string, unknown>>;
}

function connect(url: string): Promise<TestClient> {
  const ws = new WebSocket(url);
  const queue: Record<string, unknown>[] = [];
  const waiters: {
    predicate: (message: Record<string, unknown>) => boolean;
    resolve: (message: Record<string, unknown>) => void;
  }[] = [];
  ws.on("message", (raw) => {
    const message = JSON.parse(String(raw)) as Record<string, unknown>;
    const index = waiters.findIndex((waiter) => waiter.predicate(message));
    if (index >= 0) {
      waiters.splice(index, 1)[0]!.resolve(message);
    } else {
      queue.push(message);
    }
  });
  const next = (predicate: (message: Record<string, unknown>) => boolean) => {
    const index = queue.findIndex(predicate);
    if (index >= 0) return Promise.resolve(queue.splice(index, 1)[0]!);
    return new Promise<Record<string, unknown>>((resolve) => waiters.push({ predicate, resolve }));
  };
  return new Promise((resolve, reject) => {
    ws.once("open", () => resolve({ ws, next }));
    ws.once("error", reject);
  });
}

const closeables: { close(): void }[] = [];

afterEach(() => {
  for (const item of closeables.splice(0)) item.close();
});

describe("pad websocket relay", () => {
  it("relays pad presses and timer phases between display and pads", async () => {
    const rooms = new PadRoomManager();
    const server = createServer((_request, response) => {
      response.writeHead(404);
      response.end();
    });
    const detach = attachPadWebSocket(server, rooms, "");
    closeables.push({
      close: () => {
        detach();
        server.close();
      },
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    const base = `ws://127.0.0.1:${port}/api/pads/ws`;
    const room = rooms.createRoom("account", Date.now());
    const left = rooms.join(room.code, "left", Date.now())!;
    const right = rooms.join(room.code, "right", Date.now())!;

    const display = await connect(
      `${base}?room=${room.roomId}&token=${room.displayToken}`,
    );
    closeables.push(display.ws);
    const leftPad = await connect(`${base}?room=${room.roomId}&token=${left.padToken}`);
    closeables.push(leftPad.ws);
    const rightPad = await connect(`${base}?room=${room.roomId}&token=${right.padToken}`);
    closeables.push(rightPad.ws);

    await display.next(
      (message) =>
        message.type === "snapshot" &&
        (message.snapshot as { connected: { left: boolean; right: boolean } }).connected.left &&
        (message.snapshot as { connected: { left: boolean; right: boolean } }).connected.right,
    );

    leftPad.ws.send(JSON.stringify({ type: "pad-state", down: true }));
    await display.next(
      (message) =>
        message.type === "snapshot" &&
        (message.snapshot as { leftDown: boolean }).leftDown === true,
    );
    rightPad.ws.send(JSON.stringify({ type: "pad-state", down: true }));
    await display.next(
      (message) =>
        message.type === "snapshot" &&
        (message.snapshot as { rightDown: boolean }).rightDown === true,
    );

    display.ws.send(JSON.stringify({ type: "phase", phase: "ready" }));
    await leftPad.next(
      (message) =>
        message.type === "snapshot" &&
        (message.snapshot as { phase: string }).phase === "ready",
    );

    leftPad.ws.close();
    await display.next(
      (message) =>
        message.type === "snapshot" &&
        (message.snapshot as { connected: { left: boolean } }).connected.left === false &&
        (message.snapshot as { leftDown: boolean }).leftDown === false,
    );
  });
});
