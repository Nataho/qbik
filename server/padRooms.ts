import crypto from "node:crypto";
import type {
  PadDisplayPhase,
  PadJoinDto,
  PadRoomDto,
  PadSide,
  PadSnapshot,
} from "../shared/pad";

export const PAD_ROOM_TTL_MS = 30 * 60 * 1000;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

interface PadRoomRecord {
  id: string;
  code: string;
  accountId: string;
  displayToken: string;
  padTokens: Partial<Record<PadSide, string>>;
  leftDown: boolean;
  rightDown: boolean;
  connected: { left: boolean; right: boolean };
  displayConnected: boolean;
  phase: PadDisplayPhase;
  createdAt: number;
  expiresAt: number;
}

export interface PadRoomConnect {
  role: "display" | "pad";
  side?: PadSide;
}

export class PadRoomManager {
  private readonly rooms = new Map<string, PadRoomRecord>();
  private readonly byCode = new Map<string, string>();
  private readonly ttlMs: number;
  onRoomRemoved?: (roomId: string) => void;

  constructor(ttlMs = PAD_ROOM_TTL_MS) {
    this.ttlMs = ttlMs;
  }

  private makeCode(): string {
    for (;;) {
      const bytes = crypto.randomBytes(6);
      let code = "";
      for (const byte of bytes) {
        code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
      }
      if (!this.byCode.has(code)) return code;
    }
  }

  private makeToken(): string {
    return crypto.randomBytes(24).toString("hex");
  }

  private touch(room: PadRoomRecord, now: number): void {
    room.expiresAt = now + this.ttlMs;
  }

  private activeRoom(id: string, now: number): PadRoomRecord | null {
    const room = this.rooms.get(id);
    if (!room) return null;
    if (room.expiresAt <= now) {
      this.removeRoom(room.id);
      return null;
    }
    return room;
  }

  private activeByCode(code: string, now: number): PadRoomRecord | null {
    const id = this.byCode.get(code);
    if (!id) return null;
    return this.activeRoom(id, now);
  }

  private snapshot(room: PadRoomRecord): PadSnapshot {
    return {
      leftDown: room.leftDown,
      rightDown: room.rightDown,
      connected: { ...room.connected },
      displayConnected: room.displayConnected,
      phase: room.phase,
      updatedAt: Date.now(),
    };
  }

  createRoom(accountId: string, now: number): PadRoomDto {
    this.cleanupExpired(now);
    const id = crypto.randomUUID();
    const code = this.makeCode();
    const room: PadRoomRecord = {
      id,
      code,
      accountId,
      displayToken: this.makeToken(),
      padTokens: {},
      leftDown: false,
      rightDown: false,
      connected: { left: false, right: false },
      displayConnected: false,
      phase: "idle",
      createdAt: now,
      expiresAt: now + this.ttlMs,
    };
    this.rooms.set(id, room);
    this.byCode.set(code, id);
    return {
      roomId: room.id,
      code: room.code,
      displayToken: room.displayToken,
      expiresAt: room.expiresAt,
    };
  }

  join(codeInput: string, side: PadSide, now: number): PadJoinDto | null {
    const code = codeInput.trim().toUpperCase();
    const room = this.activeByCode(code, now);
    if (!room) return null;
    const padToken = this.makeToken();
    room.padTokens[side] = padToken;
    this.touch(room, now);
    return { roomId: room.id, side, padToken, expiresAt: room.expiresAt };
  }

  connect(roomId: string, token: string, now: number): PadRoomConnect | null {
    const room = this.activeRoom(roomId, now);
    if (!room) return null;
    if (token && token === room.displayToken) {
      this.touch(room, now);
      return { role: "display" };
    }
    for (const side of ["left", "right"] as PadSide[]) {
      if (token && room.padTokens[side] === token) {
        this.touch(room, now);
        return { role: "pad", side };
      }
    }
    return null;
  }

  setPad(roomId: string, side: PadSide, down: boolean, now: number): PadSnapshot | null {
    const room = this.activeRoom(roomId, now);
    if (!room) return null;
    if (side === "left") room.leftDown = down;
    else room.rightDown = down;
    this.touch(room, now);
    return { ...this.snapshot(room), updatedAt: now };
  }

  setPhase(roomId: string, phase: PadDisplayPhase, now: number): PadSnapshot | null {
    const room = this.activeRoom(roomId, now);
    if (!room) return null;
    room.phase = phase;
    this.touch(room, now);
    return { ...this.snapshot(room), updatedAt: now };
  }

  setConnected(
    roomId: string,
    role: "display" | "pad",
    side: PadSide | undefined,
    connected: boolean,
    now: number,
  ): PadSnapshot | null {
    const room = this.activeRoom(roomId, now);
    if (!room) return null;
    if (role === "display") {
      room.displayConnected = connected;
    } else if (side) {
      room.connected[side] = connected;
      if (!connected) {
        if (side === "left") room.leftDown = false;
        else room.rightDown = false;
      }
    }
    this.touch(room, now);
    return { ...this.snapshot(room), updatedAt: now };
  }

  getSnapshot(roomId: string, now: number): PadSnapshot | null {
    const room = this.activeRoom(roomId, now);
    return room ? { ...this.snapshot(room), updatedAt: now } : null;
  }

  closeRoom(roomId: string, accountId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room || room.accountId !== accountId) return false;
    this.removeRoom(roomId);
    return true;
  }

  removeRoom(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    this.rooms.delete(roomId);
    this.byCode.delete(room.code);
    this.onRoomRemoved?.(roomId);
  }

  cleanupExpired(now: number): string[] {
    const removed: string[] = [];
    for (const room of [...this.rooms.values()]) {
      if (room.expiresAt <= now) {
        removed.push(room.id);
        this.removeRoom(room.id);
      }
    }
    return removed;
  }
}
