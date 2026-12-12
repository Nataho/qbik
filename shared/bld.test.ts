import { describe, expect, it } from "vitest";
import {
  bldBoard,
  bldFaceletLabels,
  bldFacelets,
  DEFAULT_BLD_SETTINGS,
  evaluateBld,
  validateBldSettings,
  type BldEdgeRead,
  type BldMode,
  type BldSettings,
} from "./bld";
import type { FaceName } from "./types";

const SCRAMBLES = [
  "R U R' U'",
  "F R U' R' U' R U R' F'",
  "D2 L2 B R' U F2 D' L U2 B2",
  "R2 U2 F' L2 D B2 R' U' F2 L2 D2 B' R2",
  "U' L2 F2 D' B R' U2 L F' D2 R2 B2 U'",
];

function reference(
  scramble: string,
  settings: BldSettings = DEFAULT_BLD_SETTINGS,
  mode: BldMode = "full",
) {
  return evaluateBld({
    scramble,
    settings,
    mode,
    edgeInput: "",
    cornerInput: "",
    parityPressed: false,
  });
}

function fullSolution(scramble: string, settings: BldSettings = DEFAULT_BLD_SETTINGS) {
  const empty = reference(scramble, settings);
  return {
    empty,
    result: evaluateBld({
      scramble,
      settings,
      mode: "full",
      edgeInput: empty.edge.reference.join(""),
      cornerInput: empty.corner.reference.join(""),
      parityPressed: empty.parity.expected,
    }),
  };
}

function randomScramble(length: number, startSeed: number): string {
  let seed = startSeed;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const moves: string[] = [];
  let previous = "";
  while (moves.length < length) {
    const face = "UDLRFB"[Math.floor(random() * 6)]!;
    if (face === previous) continue;
    previous = face;
    const suffix = ["", "'", "2"][Math.floor(random() * 3)]!;
    moves.push(face + suffix);
  }
  return moves.join(" ");
}

describe("Old Pochmann evaluation", () => {
  for (const scramble of SCRAMBLES) {
    it(`accepts its own top-reading reference for ${scramble}`, () => {
      const { empty, result } = fullSolution(scramble);
      expect(result.edge.reference).toEqual(empty.edge.reference);
      expect(result.corner.reference).toEqual(empty.corner.reference);
      expect(result.pass).toBe(true);
    });
  }

  for (const scramble of SCRAMBLES) {
    it(`accepts its own side-reading reference for ${scramble}`, () => {
      const settings: BldSettings = { ...DEFAULT_BLD_SETTINGS, edgeRead: "side" };
      const { result } = fullSolution(scramble, settings);
      expect(result.pass).toBe(true);
    });
  }

  it("accepts only the requested piece set in edges and corners modes", () => {
    const scramble = "D2 L2 B R' U F2 D' L U2 B2";
    const empty = reference(scramble);
    expect(empty.corner.reference.length).toBeGreaterThan(0);
    expect(empty.edge.reference.length).toBeGreaterThan(0);

    const edgeOnly = evaluateBld({
      scramble,
      settings: DEFAULT_BLD_SETTINGS,
      mode: "edges",
      edgeInput: empty.edge.reference.join(""),
      cornerInput: "",
      parityPressed: false,
    });
    expect(edgeOnly.edge.pass).toBe(true);
    expect(edgeOnly.pass).toBe(true);

    const cornerOnly = evaluateBld({
      scramble,
      settings: DEFAULT_BLD_SETTINGS,
      mode: "corners",
      edgeInput: "",
      cornerInput: empty.corner.reference.join(""),
      parityPressed: false,
    });
    expect(cornerOnly.corner.pass).toBe(true);
    expect(cornerOnly.pass).toBe(true);

    const fullWithOnlyEdges = evaluateBld({
      scramble,
      settings: DEFAULT_BLD_SETTINGS,
      mode: "full",
      edgeInput: empty.edge.reference.join(""),
      cornerInput: "",
      parityPressed: empty.parity.expected,
    });
    expect(fullWithOnlyEdges.pass).toBe(false);
  });

  it("grades the parity button when it is enabled", () => {
    const scramble = "D2 L2 B R' U F2 D' L U2 B2";
    const empty = reference(scramble);
    const both = {
      scramble,
      settings: DEFAULT_BLD_SETTINGS,
      mode: "full" as const,
      edgeInput: empty.edge.reference.join(""),
      cornerInput: empty.corner.reference.join(""),
    };
    const wrong = evaluateBld({ ...both, parityPressed: !empty.parity.expected });
    expect(wrong.pass).toBe(false);
    expect(wrong.parity.pass).toBe(false);

    const right = evaluateBld({ ...both, parityPressed: empty.parity.expected });
    expect(right.pass).toBe(true);
    expect(right.parity.pass).toBe(true);
  });

  it("accounts for parity without grading it when the button is disabled", () => {
    const scramble = "D2 L2 B R' U F2 D' L U2 B2";
    const settings: BldSettings = { ...DEFAULT_BLD_SETTINGS, parityEnabled: false };
    const empty = reference(scramble, settings);
    const result = evaluateBld({
      scramble,
      settings,
      mode: "full",
      edgeInput: empty.edge.reference.join(""),
      cornerInput: empty.corner.reference.join(""),
      parityPressed: false,
    });
    expect(result.pass).toBe(true);
    expect(result.parity.enabled).toBe(false);
    expect(result.parity.expected).toBe(empty.parity.expected);
  });

  it("handles a flipped edge memo in both reading modes", () => {
    const scramble = "L D2 B2 F R' F' U D' U R B F2 R F B2 U2 F D2 L2 R'";
    for (const edgeRead of ["top", "side"] as BldEdgeRead[]) {
      const settings: BldSettings = { ...DEFAULT_BLD_SETTINGS, edgeRead };
      const { empty, result } = fullSolution(scramble, settings);
      expect(empty.edge.reference.join("")).toContain("AQ");
      expect(result.pass).toBe(true);
    }
  });

  it("handles twisted corners in both reading modes", () => {
    const scramble = "R U2 R' U' R U R' U' R U' R'";
    for (const edgeRead of ["top", "side"] as BldEdgeRead[]) {
      const settings: BldSettings = { ...DEFAULT_BLD_SETTINGS, edgeRead };
      const { empty, result } = fullSolution(scramble, settings);
      expect(empty.corner.reference.length).toBeGreaterThan(0);
      expect(result.pass).toBe(true);
    }
  });

  it("round-trips deterministic random scrambles in both edge-reading modes", () => {
    for (let index = 0; index < 10; index += 1) {
      const scramble = randomScramble(20, 1000 + index);
      for (const edgeRead of ["top", "side"] as BldEdgeRead[]) {
        const settings: BldSettings = { ...DEFAULT_BLD_SETTINGS, edgeRead };
        const { result } = fullSolution(scramble, settings);
        expect(result.pass, `${edgeRead}: ${scramble}`).toBe(true);
      }
    }
  });

  it("rotates the schematic and the memo for a custom front/top", () => {
    const scramble = "D2 L2 B R' U F2 D' L U2 B2";
    const settings: BldSettings = { ...DEFAULT_BLD_SETTINGS, front: "R", top: "U" };
    const facelets = bldFacelets(scramble, settings);
    expect(facelets.F[4]).toBe("R");
    expect(facelets.U[4]).toBe("U");
    const { result } = fullSolution(scramble, settings);
    expect(result.pass).toBe(true);
  });

  it("labels every current sticker with the letter that drives the memo", () => {
    const edgeBufferKeys = new Set(["U12", "R01"]);
    const cornerBufferKeys = new Set(["U00", "L00", "B02"]);
    for (const scramble of SCRAMBLES) {
      for (const edgeRead of ["top", "side"] as BldEdgeRead[]) {
        const settings: BldSettings = { ...DEFAULT_BLD_SETTINGS, edgeRead };
        const board = bldBoard(scramble, settings);
        const labels = bldFaceletLabels(settings);
        const empty = reference(scramble, settings);

        const edgeStart = edgeRead === "top" ? "U12" : "R01";
        const edgeHome = board.homes.get(edgeStart)!;
        if (!edgeBufferKeys.has(edgeHome)) {
          expect(labels.get(edgeHome)?.label).toBe(empty.edge.reference[0]);
        }

        const cornerHome = board.homes.get("U00")!;
        if (!cornerBufferKeys.has(cornerHome)) {
          expect(labels.get(cornerHome)?.label).toBe(empty.corner.reference[0]);
        }
      }
    }
  });

  it("supports every valid front/top orientation", () => {
    const faces: FaceName[] = ["U", "R", "F", "D", "L", "B"];
    const opposite: Record<FaceName, FaceName> = {
      U: "D",
      D: "U",
      F: "B",
      B: "F",
      R: "L",
      L: "R",
    };
    const scramble = "D2 L2 B R' U F2 D' L U2 B2";
    for (const front of faces) {
      for (const top of faces) {
        if (front === top || opposite[front] === top) continue;
        const settings: BldSettings = { ...DEFAULT_BLD_SETTINGS, front, top };
        const facelets = bldFacelets(scramble, settings);
        expect(facelets.F[4]).toBe(front);
        expect(facelets.U[4]).toBe(top);
        const { result } = fullSolution(scramble, settings);
        expect(result.pass, `${front}/${top}`).toBe(true);
      }
    }
  });

  it("supports a fully custom letter scheme", () => {
    const scramble = "D2 L2 B R' U F2 D' L U2 B2";
    const settings: BldSettings = {
      ...DEFAULT_BLD_SETTINGS,
      edgeLabels: "ZYXWVUTSRQPONMLKJIHGFEDC",
      cornerLabels: "CDEFGHIJKLMNOPQRSTUVWXYZ",
    };
    const { empty, result } = fullSolution(scramble, settings);
    expect(empty.edge.reference.every((letter) => settings.edgeLabels.includes(letter))).toBe(true);
    expect(empty.corner.reference.every((letter) => settings.cornerLabels.includes(letter))).toBe(true);
    expect(result.pass).toBe(true);
  });

  it("rejects a buffer letter even when that set is already solved", () => {
    const result = evaluateBld({
      scramble: "",
      settings: DEFAULT_BLD_SETTINGS,
      mode: "edges",
      edgeInput: "B",
      cornerInput: "",
      parityPressed: false,
    });
    expect(result.pass).toBe(false);
    expect(result.edge.invalidIndex).toBe(0);
  });

  it("does not care about spaces or lowercase in the input", () => {
    const scramble = "D2 L2 B R' U F2 D' L U2 B2";
    const empty = reference(scramble);
    const result = evaluateBld({
      scramble,
      settings: DEFAULT_BLD_SETTINGS,
      mode: "edges",
      edgeInput: empty.edge.reference.join(" ").toLowerCase(),
      cornerInput: "",
      parityPressed: false,
    });
    expect(result.pass).toBe(true);
  });

  it("validates colour and label settings", () => {
    expect(validateBldSettings({ front: "U", top: "D" })).toBeTruthy();
    expect(validateBldSettings({ front: "F", top: "F" })).toBeTruthy();
    expect(validateBldSettings({ front: "F", top: "U" })).toBeNull();
    expect(validateBldSettings({ edgeLabels: "ABC" })).toBeTruthy();
    expect(validateBldSettings({ edgeLabels: "A".repeat(24) })).toBeTruthy();
  });
});
