export type PadSide = "left" | "right";

export type PadDisplayPhase =
  | "idle"
  | "holding"
  | "ready"
  | "running"
  | "result"
  | "inspection";

export interface PadSnapshot {
  leftDown: boolean;
  rightDown: boolean;
  connected: { left: boolean; right: boolean };
  displayConnected: boolean;
  phase: PadDisplayPhase;
  updatedAt: number;
}

export interface PadRoomDto {
  roomId: string;
  code: string;
  displayToken: string;
  expiresAt: number;
}

export interface PadJoinDto {
  roomId: string;
  side: PadSide;
  padToken: string;
  expiresAt: number;
}

export type PadClientMessage =
  | { type: "pad-state"; down: boolean }
  | { type: "phase"; phase: PadDisplayPhase };

export type PadServerMessage =
  | { type: "snapshot"; snapshot: PadSnapshot }
  | { type: "error"; error: string };
