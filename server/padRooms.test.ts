import { describe, expect, it, vi } from "vitest";
import { PadRoomManager } from "./padRooms";

describe("PadRoomManager", () => {
  it("creates rooms, joins both sides, and relays pad state and phase", () => {
    const rooms = new PadRoomManager(10_000);
    const now = 1000;
    const room = rooms.createRoom("account", now);
    expect(room.code).toMatch(/^[A-Z2-9]{6}$/);
    expect(room.displayToken).toHaveLength(48);

    const left = rooms.join(room.code.toLowerCase(), "left", now);
    const right = rooms.join(room.code, "right", now);
    expect(left?.side).toBe("left");
    expect(right?.side).toBe("right");
    expect(rooms.join("BADCODE", "left", now)).toBeNull();

    expect(rooms.connect(room.roomId, room.displayToken, now)).toEqual({ role: "display" });
    expect(rooms.connect(room.roomId, left!.padToken, now)).toEqual({
      role: "pad",
      side: "left",
    });
    expect(rooms.connect(room.roomId, "wrong", now)).toBeNull();

    expect(rooms.setPad(room.roomId, "left", true, now)?.leftDown).toBe(true);
    expect(rooms.setPad(room.roomId, "right", true, now)?.rightDown).toBe(true);
    expect(rooms.setPhase(room.roomId, "ready", now)?.phase).toBe("ready");
    const connected = rooms.setConnected(room.roomId, "pad", "left", true, now);
    expect(connected?.connected.left).toBe(true);
    const disconnected = rooms.setConnected(room.roomId, "pad", "left", false, now);
    expect(disconnected?.connected.left).toBe(false);
    expect(disconnected?.leftDown).toBe(false);
  });

  it("replaces a side token and expires inactive rooms once", () => {
    const rooms = new PadRoomManager(5_000);
    const now = 1000;
    const room = rooms.createRoom("account", now);
    const first = rooms.join(room.code, "left", now)!;
    const second = rooms.join(room.code, "left", now + 100)!;
    expect(rooms.connect(room.roomId, first.padToken, now + 100)).toBeNull();
    expect(rooms.connect(room.roomId, second.padToken, now + 100)).toEqual({
      role: "pad",
      side: "left",
    });

    const removed = vi.fn();
    rooms.onRoomRemoved = removed;
    expect(rooms.getSnapshot(room.roomId, now + 6_000)).toBeNull();
    expect(removed).toHaveBeenCalledWith(room.roomId);
    expect(rooms.cleanupExpired(now + 20_000)).toEqual([]);
  });

  it("only lets the owning account close a room", () => {
    const rooms = new PadRoomManager();
    const room = rooms.createRoom("owner", 1000);
    expect(rooms.closeRoom(room.roomId, "other")).toBe(false);
    expect(rooms.closeRoom(room.roomId, "owner")).toBe(true);
    expect(rooms.getSnapshot(room.roomId, 1000)).toBeNull();
  });
});
