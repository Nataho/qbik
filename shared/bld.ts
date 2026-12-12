import {
  FACE_KEYS,
  FACE_NORMALS,
  invertAlgorithm,
  projectSticker,
  rotateVector,
  solvedFacelets,
  type Axis,
  type Vec3,
} from "./cube";
import type { FaceName, Facelets } from "./types";

export type BldMode = "full" | "edges" | "corners";
export type BldEdgeRead = "top" | "side";
export type BldPieceType = "edge" | "corner";

export interface BldSettings {
  front: FaceName;
  top: FaceName;
  edgeRead: BldEdgeRead;
  parityEnabled: boolean;
  edgeLabels: string;
  cornerLabels: string;
}

export const DEFAULT_BLD_LABELS = "ABCDEFGHIJKLMNOPQRSTUVWX";
export const DEFAULT_BLD_SETTINGS: BldSettings = {
  front: "F",
  top: "U",
  edgeRead: "top",
  parityEnabled: true,
  edgeLabels: DEFAULT_BLD_LABELS,
  cornerLabels: DEFAULT_BLD_LABELS,
};

export interface FaceletPosition {
  face: FaceName;
  row: number;
  col: number;
}

export interface BldReference {
  labels: string[];
}

export type BldErrorKind = "invalid" | "wrong-target" | "break" | "extra" | "incomplete";

export interface BldSideResult {
  input: string;
  letters: string[];
  /** One full valid memo from the original scramble, kept for parity and tests. */
  reference: string[];
  /** The expected next targets after the user's valid prefix. */
  continuation: string[];
  pass: boolean;
  mismatchIndex: number | null;
  invalidIndex: number | null;
  errorKind: BldErrorKind | null;
}

export interface BldEvaluation {
  pass: boolean;
  mode: BldMode;
  edge: BldSideResult;
  corner: BldSideResult;
  parity: {
    enabled: boolean;
    expected: boolean;
    pressed: boolean;
    pass: boolean;
  };
}

interface BldSticker {
  current: Vec3;
  normal: Vec3;
  home: Vec3;
  homeNormal: Vec3;
  color: FaceName;
}

interface MoveDefinition {
  axis: Axis;
  layers: (-1 | 0 | 1)[];
  clockwise: number;
}

const FACE_MOVES: Record<string, MoveDefinition> = {
  U: { axis: "y", layers: [1], clockwise: -1 },
  D: { axis: "y", layers: [-1], clockwise: 1 },
  R: { axis: "x", layers: [1], clockwise: -1 },
  L: { axis: "x", layers: [-1], clockwise: 1 },
  F: { axis: "z", layers: [1], clockwise: -1 },
  B: { axis: "z", layers: [-1], clockwise: 1 },
};

const WIDE_MOVES: Record<string, MoveDefinition> = {
  l: { axis: "x", layers: [-1, 0], clockwise: 1 },
  d: { axis: "y", layers: [-1, 0], clockwise: 1 },
};

const OPPOSITE: Record<FaceName, FaceName> = {
  U: "D",
  D: "U",
  F: "B",
  B: "F",
  R: "L",
  L: "R",
};

const WHOLE_ROTATIONS: Record<string, { axis: Axis; turns: number }> = {
  x: { axis: "x", turns: -1 },
  "x'": { axis: "x", turns: 1 },
  x2: { axis: "x", turns: 2 },
  y: { axis: "y", turns: -1 },
  "y'": { axis: "y", turns: 1 },
  y2: { axis: "y", turns: 2 },
  z: { axis: "z", turns: -1 },
  "z'": { axis: "z", turns: 1 },
  z2: { axis: "z", turns: 2 },
};

const EDGE_LETTERS = [
  ["A", "U", 0, 1],
  ["B", "U", 1, 2],
  ["C", "U", 2, 1],
  ["D", "U", 1, 0],
  ["E", "L", 0, 1],
  ["F", "L", 1, 2],
  ["G", "L", 2, 1],
  ["H", "L", 1, 0],
  ["I", "F", 0, 1],
  ["J", "F", 1, 2],
  ["K", "F", 2, 1],
  ["L", "F", 1, 0],
  ["M", "R", 0, 1],
  ["N", "R", 1, 2],
  ["O", "R", 2, 1],
  ["P", "R", 1, 0],
  ["Q", "B", 0, 1],
  ["R", "B", 1, 2],
  ["S", "B", 2, 1],
  ["T", "B", 1, 0],
  ["U", "D", 0, 1],
  ["V", "D", 1, 2],
  ["W", "D", 2, 1],
  ["X", "D", 1, 0],
] as const;

const CORNER_LETTERS = [
  ["A", "U", 0, 0],
  ["B", "U", 0, 2],
  ["C", "U", 2, 2],
  ["D", "U", 2, 0],
  ["E", "L", 0, 0],
  ["F", "L", 0, 2],
  ["G", "L", 2, 2],
  ["H", "L", 2, 0],
  ["I", "F", 0, 0],
  ["J", "F", 0, 2],
  ["K", "F", 2, 2],
  ["L", "F", 2, 0],
  ["M", "R", 0, 0],
  ["N", "R", 0, 2],
  ["O", "R", 2, 2],
  ["P", "R", 2, 0],
  ["Q", "B", 0, 0],
  ["R", "B", 0, 2],
  ["S", "B", 2, 2],
  ["T", "B", 2, 0],
  ["U", "D", 0, 0],
  ["V", "D", 0, 2],
  ["W", "D", 2, 2],
  ["X", "D", 2, 0],
] as const;

export const EDGE_DEFAULT_POSITIONS: FaceletPosition[] = EDGE_LETTERS.map(
  ([, face, row, col]) => ({ face: face as FaceName, row, col }),
);

export const CORNER_DEFAULT_POSITIONS: FaceletPosition[] = CORNER_LETTERS.map(
  ([, face, row, col]) => ({ face: face as FaceName, row, col }),
);

const EDGE_TOP_SETUPS: Record<string, string> = {
  A: "l2 D' L2",
  C: "l2 D L2",
  D: "",
  E: "L d' L",
  F: "d' L",
  G: "L' d' L",
  H: "d L'",
  I: "l D' L2",
  J: "d2 L",
  K: "l D L2",
  L: "L'",
  N: "d L",
  O: "D' l D L2",
  P: "d' L'",
  Q: "l' D L2",
  R: "L",
  S: "l' D' L2",
  T: "d2 L'",
  U: "D' L2",
  V: "D2 L2",
  W: "D L2",
  X: "L2",
};

const EDGE_SIDE_SETUPS: Record<string, string> = {
  A: "l' D L2",
  C: "l D' L2",
  D: "L d' L",
  E: "D",
  F: "L'",
  G: "L2",
  H: "L",
  I: "R2 U R2",
  J: "d' L'",
  K: "D' L2",
  L: "d' L",
  N: "d2 L'",
  O: "D2 L2",
  P: "d2 L",
  Q: "R2 U' R2",
  R: "d L'",
  S: "D L2",
  T: "d L",
  U: "F L' F'",
  V: "D B' L B",
  W: "B' L B",
  X: "L d L'",
};

const CORNER_SETUPS: Record<string, string> = {
  B: "R D'",
  C: "F",
  D: "F R'",
  F: "F2",
  G: "D2 R",
  H: "D2",
  I: "F' D",
  J: "R2 D'",
  K: "F D",
  L: "D",
  M: "R'",
  N: "R2",
  O: "R",
  P: "",
  Q: "R' F",
  S: "D' R",
  T: "D'",
  U: "F'",
  V: "F' R'",
  W: "R2 F",
  X: "D F'",
};

const T_PERM = "R U R' U' R' F R2 U' R' U' R U R' F'";
const Y_PERM = "R U' R' U' R U R' F' R U R' U' R' F R";
const RA_PERM = "R U' R' U' R U R D R' U' R D' R' U2 R' U'";

export function faceletKey(position: FaceletPosition): string {
  return `${position.face}${position.row}${position.col}`;
}

export interface BldFaceletLabel {
  type: BldPieceType;
  label: string;
  defaultLetter: string;
}

export function bldFaceletLabels(settings: BldSettings): Map<string, BldFaceletLabel> {
  const labels = new Map<string, BldFaceletLabel>();
  EDGE_DEFAULT_POSITIONS.forEach((position, index) => {
    const defaultLetter = String.fromCharCode(65 + index);
    labels.set(faceletKey(position), {
      type: "edge",
      label: settings.edgeLabels[index] ?? "",
      defaultLetter,
    });
  });
  CORNER_DEFAULT_POSITIONS.forEach((position, index) => {
    const defaultLetter = String.fromCharCode(65 + index);
    labels.set(faceletKey(position), {
      type: "corner",
      label: settings.cornerLabels[index] ?? "",
      defaultLetter,
    });
  });
  return labels;
}

function sameFacelet(a: FaceletPosition, b: FaceletPosition): boolean {
  return a.face === b.face && a.row === b.row && a.col === b.col;
}

function faceFromNormal(normal: Vec3): FaceName | null {
  for (const face of FACE_KEYS) {
    const target = FACE_NORMALS[face];
    if (normal.x === target.x && normal.y === target.y && normal.z === target.z) {
      return face;
    }
  }
  return null;
}

function projectHome(sticker: BldSticker): FaceletPosition {
  const projected = projectSticker({ position: sticker.home, normal: sticker.homeNormal });
  if (!projected) throw new Error("Could not project a cube sticker.");
  return projected;
}

function pieceType(sticker: BldSticker): BldPieceType | "center" {
  const nonZero = [sticker.home.x, sticker.home.y, sticker.home.z].filter((value) => value !== 0).length;
  if (nonZero === 2) return "edge";
  if (nonZero === 3) return "corner";
  return "center";
}

class BldState {
  private stickers: BldSticker[];

  constructor(stickers: BldSticker[]) {
    this.stickers = stickers;
  }

  static solved(): BldState {
    const stickers: BldSticker[] = [];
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
          stickers.push({
            current: { ...position },
            normal: { ...normal },
            home: { ...position },
            homeNormal: { ...normal },
            color: face,
          });
        }
      }
    }
    return new BldState(stickers);
  }

  clone(): BldState {
    return new BldState(
      this.stickers.map((sticker) => ({
        current: { ...sticker.current },
        normal: { ...sticker.normal },
        home: { ...sticker.home },
        homeNormal: { ...sticker.homeNormal },
        color: sticker.color,
      })),
    );
  }

  applyAlgorithm(algorithm: string): void {
    for (const token of algorithm.trim().split(/\s+/).filter(Boolean)) {
      this.applyMove(token);
    }
  }

  applyMove(token: string): void {
    const match = /^([URFDLBld])(['2]?)$/.exec(token);
    if (!match) return;
    const definition = FACE_MOVES[match[1]] ?? WIDE_MOVES[match[1]];
    if (!definition) return;
    let turns = definition.clockwise;
    if (match[2] === "'") turns = -turns;
    if (match[2] === "2") turns *= 2;

    for (const sticker of this.stickers) {
      if (!definition.layers.includes(sticker.current[definition.axis] as -1 | 0 | 1)) continue;
      sticker.current = rotateVector(sticker.current, definition.axis, turns);
      sticker.normal = rotateVector(sticker.normal, definition.axis, turns);
    }
  }

  applyRotation(token: string): void {
    const rotation = WHOLE_ROTATIONS[token];
    if (!rotation) return;
    for (const sticker of this.stickers) {
      sticker.current = rotateVector(sticker.current, rotation.axis, rotation.turns);
      sticker.normal = rotateVector(sticker.normal, rotation.axis, rotation.turns);
      sticker.home = rotateVector(sticker.home, rotation.axis, rotation.turns);
      sticker.homeNormal = rotateVector(sticker.homeNormal, rotation.axis, rotation.turns);
    }
  }

  stickerAt(position: FaceletPosition): BldSticker {
    for (const sticker of this.stickers) {
      const projected = projectSticker({ position: sticker.current, normal: sticker.normal });
      if (projected && sameFacelet(projected, position)) return sticker;
    }
    throw new Error("No sticker at that facelet.");
  }

  homeOf(position: FaceletPosition): FaceletPosition {
    return projectHome(this.stickerAt(position));
  }

  isSolved(type?: BldPieceType): boolean {
    return this.stickers.every((sticker) => {
      const kind = pieceType(sticker);
      if (kind === "center") return true;
      if (type && kind !== type) return true;
      return (
        sticker.current.x === sticker.home.x &&
        sticker.current.y === sticker.home.y &&
        sticker.current.z === sticker.home.z &&
        sticker.normal.x === sticker.homeNormal.x &&
        sticker.normal.y === sticker.homeNormal.y &&
        sticker.normal.z === sticker.homeNormal.z
      );
    });
  }

  facelets(): Facelets {
    const facelets = solvedFacelets();
    for (const sticker of this.stickers) {
      const projected = projectSticker({ position: sticker.current, normal: sticker.normal });
      if (!projected) continue;
      facelets[projected.face][projected.row * 3 + projected.col] = sticker.color;
    }
    return facelets;
  }

}

function rotateFaceMap(
  map: Record<FaceName, FaceName>,
  axis: Axis,
  turns: number,
): Record<FaceName, FaceName> {
  const next = {} as Record<FaceName, FaceName>;
  for (const face of FACE_KEYS) {
    const rotatedNormal = rotateVector(FACE_NORMALS[face], axis, turns);
    const targetFace = faceFromNormal(rotatedNormal);
    if (!targetFace) throw new Error("Invalid face rotation.");
    next[targetFace] = map[face];
  }
  return next;
}

function findOrientation(top: FaceName, front: FaceName): string[] {
  if (top === front) {
    throw new Error("Front and top colours must be different.");
  }
  if (OPPOSITE[top] === front) {
    throw new Error("Front and top colours cannot be opposite.");
  }
  const start: Record<FaceName, FaceName> = {
    U: "U",
    D: "D",
    F: "F",
    B: "B",
    R: "R",
    L: "L",
  };
  const tokens = ["x", "x'", "y", "y'", "z", "z'"];
  const mapKey = (map: Record<FaceName, FaceName>) =>
    FACE_KEYS.map((face) => map[face]).join("");
  const queue: { map: Record<FaceName, FaceName>; sequence: string[] }[] = [
    { map: start, sequence: [] },
  ];
  const seen = new Set([mapKey(start)]);
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.map.U === top && current.map.F === front) return current.sequence;
    for (const token of tokens) {
      const rotation = WHOLE_ROTATIONS[token];
      const map = rotateFaceMap(current.map, rotation.axis, rotation.turns);
      const key = mapKey(map);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ map, sequence: [...current.sequence, token] });
    }
  }
  throw new Error("The selected colours cannot be used as front and top.");
}

function schemeFor(type: BldPieceType, labels: string) {
  if (labels.length !== 24 || !/^[A-Z]{24}$/.test(labels)) {
    throw new Error("Each letter scheme needs 24 letters from A to Z.");
  }
  if (new Set(labels).size !== 24) {
    throw new Error("Letter scheme labels must be unique.");
  }
  const defaults = type === "edge" ? EDGE_DEFAULT_POSITIONS : CORNER_DEFAULT_POSITIONS;
  const byLetter = new Map<string, FaceletPosition>();
  const byPosition = new Map<string, { defaultLetter: string; label: string }>();
  defaults.forEach((position, index) => {
    const defaultLetter = String.fromCharCode(65 + index);
    const label = labels[index]!;
    byLetter.set(label, position);
    byPosition.set(faceletKey(position), { defaultLetter, label });
  });
  return { byLetter, byPosition };
}

type Scheme = ReturnType<typeof schemeFor>;

function parseLetters(input: string): string[] {
  return [...input.toUpperCase()].filter((char) => /[A-Z]/.test(char));
}

function bufferPositions(type: BldPieceType): FaceletPosition[] {
  if (type === "edge") {
    return [
      { face: "U", row: 1, col: 2 },
      { face: "R", row: 0, col: 1 },
    ];
  }
  return [
    { face: "U", row: 0, col: 0 },
    { face: "L", row: 0, col: 0 },
    { face: "B", row: 0, col: 2 },
  ];
}

function startFacelet(type: BldPieceType, edgeRead: BldEdgeRead): FaceletPosition {
  if (type === "corner") return { face: "U", row: 0, col: 0 };
  return edgeRead === "top"
    ? { face: "U", row: 1, col: 2 }
    : { face: "R", row: 0, col: 1 };
}

function isBufferPosition(position: FaceletPosition, type: BldPieceType): boolean {
  return bufferPositions(type).some((buffer) => sameFacelet(position, buffer));
}

function targetPositions(type: BldPieceType): FaceletPosition[] {
  const all = type === "edge" ? EDGE_DEFAULT_POSITIONS : CORNER_DEFAULT_POSITIONS;
  return all.filter((position) => !isBufferPosition(position, type));
}

function setupFor(
  type: BldPieceType,
  defaultLetter: string,
  edgeRead: BldEdgeRead,
): string | null {
  if (type === "edge") {
    const table = edgeRead === "side" ? EDGE_SIDE_SETUPS : EDGE_TOP_SETUPS;
    return table[defaultLetter] ?? null;
  }
  return CORNER_SETUPS[defaultLetter] ?? null;
}

function applyTarget(
  state: BldState,
  type: BldPieceType,
  target: FaceletPosition,
  edgeRead: BldEdgeRead = "top",
): void {
  const positions = type === "edge" ? EDGE_DEFAULT_POSITIONS : CORNER_DEFAULT_POSITIONS;
  const index = positions.findIndex((position) => sameFacelet(position, target));
  if (index < 0) throw new Error("That target does not belong to this piece type.");
  const defaultLetter = String.fromCharCode(65 + index);
  const setup = setupFor(type, defaultLetter, edgeRead);
  if (setup === null) throw new Error("The buffer is not a legal target.");
  state.applyAlgorithm(setup);
  state.applyAlgorithm(type === "edge" ? T_PERM : Y_PERM);
  state.applyAlgorithm(invertAlgorithm(setup));
}

function pickBreakTarget(
  state: BldState,
  type: BldPieceType,
  scheme: Scheme,
): FaceletPosition | null {
  const options = targetPositions(type).map((position) => ({
    position,
    label: scheme.byPosition.get(faceletKey(position))?.label ?? "~",
    home: state.homeOf(position),
  }));
  options.sort((a, b) => a.label.localeCompare(b.label));
  for (const option of options) {
    if (sameFacelet(option.position, option.home)) continue;
    return option.position;
  }
  return null;
}

function generateReference(
  state: BldState,
  type: BldPieceType,
  edgeRead: BldEdgeRead,
  scheme: Scheme,
): BldReference {
  const buffer = bufferPositions(type);
  const start = startFacelet(type, edgeRead);
  const labels: string[] = [];
  for (let iteration = 0; iteration < 100 && !state.isSolved(type); iteration += 1) {
    const home = state.homeOf(start);
    const isBuffer = buffer.some((position) => sameFacelet(position, home));
    let target: FaceletPosition | null = isBuffer ? null : home;
    if (!target) target = pickBreakTarget(state, type, scheme);
    if (!target) throw new Error("Could not find a target for the reference trace.");
    if (isBufferPosition(target, type)) {
      throw new Error("The reference trace chose a buffer target.");
    }
    labels.push(scheme.byPosition.get(faceletKey(target))?.label ?? "?");
    applyTarget(state, type, target, edgeRead);
  }
  return { labels };
}

function makeInitialState(scramble: string, settings: BldSettings): BldState {
  const state = BldState.solved();
  state.applyAlgorithm(scramble);
  const orientation = findOrientation(settings.top, settings.front);
  for (const token of orientation) state.applyRotation(token);
  return state;
}

interface PrefixValidation {
  state: BldState;
  errorIndex: number | null;
  invalidIndex: number | null;
  errorKind: BldErrorKind | null;
}

function validatePrefix(
  state: BldState,
  type: BldPieceType,
  edgeRead: BldEdgeRead,
  scheme: Scheme,
  letters: string[],
): PrefixValidation {
  const start = startFacelet(type, edgeRead);
  const buffer = bufferPositions(type);

  for (let index = 0; index < letters.length; index += 1) {
    if (state.isSolved(type)) {
      return { state, errorIndex: index, invalidIndex: null, errorKind: "extra" };
    }

    const target = scheme.byLetter.get(letters[index]!);
    if (!target || isBufferPosition(target, type)) {
      return { state, errorIndex: index, invalidIndex: index, errorKind: "invalid" };
    }

    const home = state.homeOf(start);
    const bufferHome = buffer.some((position) => sameFacelet(position, home));
    if (bufferHome) {
      if (sameFacelet(target, state.homeOf(target))) {
        return { state, errorIndex: index, invalidIndex: null, errorKind: "break" };
      }
    } else if (!sameFacelet(target, home)) {
      return { state, errorIndex: index, invalidIndex: null, errorKind: "wrong-target" };
    }

    applyTarget(state, type, target, edgeRead);
  }

  if (state.isSolved(type)) {
    return { state, errorIndex: null, invalidIndex: null, errorKind: null };
  }
  const home = state.homeOf(start);
  const bufferHome = buffer.some((position) => sameFacelet(position, home));
  return {
    state,
    errorIndex: letters.length,
    invalidIndex: null,
    errorKind: bufferHome ? "break" : "incomplete",
  };
}

function feedbackSide(
  input: string,
  letters: string[],
  initial: BldState,
  type: BldPieceType,
  edgeRead: BldEdgeRead,
  scheme: Scheme,
  accepted: boolean,
  reference: string[],
): BldSideResult {
  if (accepted) {
    return {
      input,
      letters,
      reference,
      continuation: [],
      pass: true,
      mismatchIndex: null,
      invalidIndex: null,
      errorKind: null,
    };
  }

  const validation = validatePrefix(initial.clone(), type, edgeRead, scheme, letters);
  if (validation.errorKind === null) {
    return {
      input,
      letters,
      reference,
      continuation: [],
      pass: true,
      mismatchIndex: null,
      invalidIndex: null,
      errorKind: null,
    };
  }

  const continuation = generateReference(
    validation.state.clone(),
    type,
    edgeRead,
    scheme,
  ).labels;

  return {
    input,
    letters,
    reference,
    continuation,
    pass: false,
    mismatchIndex: validation.errorIndex ?? letters.length,
    invalidIndex: validation.invalidIndex,
    errorKind: validation.errorKind,
  };
}

export function validateBldSettings(input: Partial<BldSettings>): string | null {
  if (input.front && !OPPOSITE[input.front]) {
    return "Choose a valid front colour.";
  }
  if (input.top && !OPPOSITE[input.top]) {
    return "Choose a valid top colour.";
  }
  if (input.front && input.top && input.front === input.top) {
    return "Front and top colours must be different.";
  }
  if (input.front && input.top && OPPOSITE[input.front] === input.top) {
    return "Front and top colours cannot be opposite.";
  }
  if (input.edgeRead && input.edgeRead !== "top" && input.edgeRead !== "side") {
    return "Edge reading must be top or side.";
  }
  for (const [name, labels] of [
    ["edge", input.edgeLabels],
    ["corner", input.cornerLabels],
  ] as const) {
    if (labels === undefined) continue;
    if (labels.length !== 24 || !/^[A-Z]{24}$/.test(labels)) {
      return `${name} labels must be 24 uppercase letters.`;
    }
    if (new Set(labels).size !== 24) {
      return `${name} labels must be unique.`;
    }
  }
  return null;
}

export function evaluateBld(input: {
  scramble: string;
  settings: BldSettings;
  mode: BldMode;
  edgeInput: string;
  cornerInput: string;
  parityPressed: boolean;
}): BldEvaluation {
  const settingsError = validateBldSettings(input.settings);
  if (settingsError) throw new Error(settingsError);

  const edgeScheme = schemeFor("edge", input.settings.edgeLabels);
  const cornerScheme = schemeFor("corner", input.settings.cornerLabels);
  const initial = makeInitialState(input.scramble, input.settings);
  const edgeReference =
    input.mode === "full" || input.mode === "edges"
      ? generateReference(initial.clone(), "edge", input.settings.edgeRead, edgeScheme)
      : { labels: [] };
  const cornerReference =
    input.mode === "full" || input.mode === "corners"
      ? generateReference(initial.clone(), "corner", "top", cornerScheme)
      : { labels: [] };
  const expectedParity = input.mode === "full" && edgeReference.labels.length % 2 === 1;

  const edgeLetters = parseLetters(input.edgeInput);
  const cornerLetters = parseLetters(input.cornerInput);
  const executeState = initial.clone();
  let edgeInvalidIndex: number | null = null;
  let cornerInvalidIndex: number | null = null;

  if (input.mode === "full" || input.mode === "edges") {
    for (let index = 0; index < edgeLetters.length; index += 1) {
      const target = edgeScheme.byLetter.get(edgeLetters[index]!);
      if (!target || isBufferPosition(target, "edge")) {
        edgeInvalidIndex = index;
        break;
      }
      applyTarget(executeState, "edge", target, input.settings.edgeRead);
    }
  }

  let parityPass = true;
  if (input.mode === "full") {
    if (input.settings.parityEnabled) {
      parityPass = input.parityPressed === expectedParity;
      if (input.parityPressed) executeState.applyAlgorithm(RA_PERM);
    } else if (expectedParity) {
      executeState.applyAlgorithm(RA_PERM);
    }
  }

  if (input.mode === "full" || input.mode === "corners") {
    for (let index = 0; index < cornerLetters.length; index += 1) {
      const target = cornerScheme.byLetter.get(cornerLetters[index]!);
      if (!target || isBufferPosition(target, "corner")) {
        cornerInvalidIndex = index;
        break;
      }
      applyTarget(executeState, "corner", target);
    }
  }

  const edgesSolved = executeState.isSolved("edge") && edgeInvalidIndex === null;
  const cornersSolved = executeState.isSolved("corner") && cornerInvalidIndex === null;
  const edgePass = input.mode === "edges" ? edgesSolved : input.mode === "full" ? edgesSolved : true;
  const cornerPass =
    input.mode === "corners" ? cornersSolved : input.mode === "full" ? cornersSolved : true;
  const pass =
    input.mode === "full"
      ? edgePass && cornerPass && parityPass
      : input.mode === "edges"
        ? edgePass
        : cornerPass;

  return {
    pass,
    mode: input.mode,
    edge: feedbackSide(
      input.edgeInput,
      edgeLetters,
      initial,
      "edge",
      input.settings.edgeRead,
      edgeScheme,
      edgePass,
      edgeReference.labels,
    ),
    corner: feedbackSide(
      input.cornerInput,
      cornerLetters,
      initial,
      "corner",
      "top",
      cornerScheme,
      cornerPass,
      cornerReference.labels,
    ),
    parity: {
      enabled: input.mode === "full" && input.settings.parityEnabled,
      expected: expectedParity,
      pressed: input.parityPressed,
      pass: parityPass,
    },
  };
}

export function bldFacelets(scramble: string, settings: BldSettings): Facelets {
  return makeInitialState(scramble, settings).facelets();
}
