import type { Facelets, FaceName } from "./types";

type Axis = "x" | "y" | "z";
type Vec3 = { x: number; y: number; z: number };

interface Sticker {
  position: Vec3;
  normal: Vec3;
  color: FaceName;
}

const FACE_NORMALS: Record<FaceName, Vec3> = {
  U: { x: 0, y: 1, z: 0 },
  D: { x: 0, y: -1, z: 0 },
  R: { x: 1, y: 0, z: 0 },
  L: { x: -1, y: 0, z: 0 },
  F: { x: 0, y: 0, z: 1 },
  B: { x: 0, y: 0, z: -1 },
};

const FACE_KEYS: FaceName[] = ["U", "R", "F", "D", "L", "B"];

interface MoveDefinition {
  axis: Axis;
  layer: -1 | 1;
  clockwise: number;
}

const MOVES: Record<string, MoveDefinition> = {
  U: { axis: "y", layer: 1, clockwise: -1 },
  D: { axis: "y", layer: -1, clockwise: 1 },
  R: { axis: "x", layer: 1, clockwise: -1 },
  L: { axis: "x", layer: -1, clockwise: 1 },
  F: { axis: "z", layer: 1, clockwise: -1 },
  B: { axis: "z", layer: -1, clockwise: 1 },
};

function buildSolvedStickers(): Sticker[] {
  const stickers: Sticker[] = [];
  for (const face of FACE_KEYS) {
    const normal = FACE_NORMALS[face];
    for (let a = -1; a <= 1; a += 1) {
      for (let b = -1; b <= 1; b += 1) {
        const position: Vec3 = { ...normal };
        if (normal.x !== 0) {
          position.y = a;
          position.z = b;
        } else if (normal.y !== 0) {
          position.x = a;
          position.z = b;
        } else {
          position.x = a;
          position.y = b;
        }
        stickers.push({ position, normal: { ...normal }, color: face });
      }
    }
  }
  return stickers;
}

function rotateVector(vector: Vec3, axis: Axis, quarterTurns: number): Vec3 {
  let { x, y, z } = vector;
  const turns = ((quarterTurns % 4) + 4) % 4;
  for (let i = 0; i < turns; i += 1) {
    if (axis === "x") {
      // +90 degrees around +x
      [y, z] = [-z, y];
    } else if (axis === "y") {
      // +90 degrees around +y
      [x, z] = [z, -x];
    } else {
      // +90 degrees around +z
      [x, y] = [-y, x];
    }
  }
  return { x, y, z };
}

function parseMove(move: string): { definition: MoveDefinition; turns: number } | null {
  const match = /^([URFDLB])(['2]?)$/.exec(move);
  if (!match) return null;
  const definition = MOVES[match[1]];
  if (!definition) return null;
  let quarterTurns = definition.clockwise;
  if (match[2] === "'") quarterTurns = -quarterTurns;
  if (match[2] === "2") quarterTurns *= 2;
  return { definition, turns: quarterTurns };
}

function projectSticker(sticker: Sticker): { face: FaceName; row: number; col: number } | null {
  const { normal, position } = sticker;
  for (const face of FACE_KEYS) {
    const target = FACE_NORMALS[face];
    if (normal.x === target.x && normal.y === target.y && normal.z === target.z) {
      let row = 0;
      let col = 0;
      if (face === "U") {
        row = position.z + 1;
        col = position.x + 1;
      } else if (face === "D") {
        row = 1 - position.z;
        col = position.x + 1;
      } else if (face === "F") {
        row = 1 - position.y;
        col = position.x + 1;
      } else if (face === "B") {
        row = 1 - position.y;
        col = 1 - position.x;
      } else if (face === "R") {
        row = 1 - position.y;
        col = 1 - position.z;
      } else if (face === "L") {
        row = 1 - position.y;
        col = position.z + 1;
      }
      return { face, row, col };
    }
  }
  return null;
}

export function solvedFacelets(): Facelets {
  return {
    U: Array(9).fill("U"),
    R: Array(9).fill("R"),
    F: Array(9).fill("F"),
    D: Array(9).fill("D"),
    L: Array(9).fill("L"),
    B: Array(9).fill("B"),
  };
}

export function applyScramble(scramble: string): Facelets {
  const stickers = buildSolvedStickers();

  for (const rawMove of scramble.trim().split(/\s+/)) {
    if (!rawMove) continue;
    const parsed = parseMove(rawMove);
    if (!parsed) continue;
    const { definition, turns } = parsed;
    for (const sticker of stickers) {
      if (sticker.position[definition.axis] !== definition.layer) continue;
      sticker.position = rotateVector(sticker.position, definition.axis, turns);
      sticker.normal = rotateVector(sticker.normal, definition.axis, turns);
    }
  }

  const facelets = solvedFacelets();
  for (const sticker of stickers) {
    const projected = projectSticker(sticker);
    if (!projected) continue;
    facelets[projected.face][projected.row * 3 + projected.col] = sticker.color;
  }
  return facelets;
}
