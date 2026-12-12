import { describe, expect, it } from "vitest";
import {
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

  it("keeps the side memos as solved when only parity is wrong", () => {
    const scramble = "D2 L2 B R' U F2 D' L U2 B2";
    const empty = reference(scramble);
    const result = evaluateBld({
      scramble,
      settings: DEFAULT_BLD_SETTINGS,
      mode: "full",
      edgeInput: empty.edge.reference.join(""),
      cornerInput: empty.corner.reference.join(""),
      parityPressed: !empty.parity.expected,
    });
    expect(result.pass).toBe(false);
    expect(result.edge.pass).toBe(true);
    expect(result.corner.pass).toBe(true);
    expect(result.parity.pass).toBe(false);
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

  it("uses the standard A–X maps shown on the net as defaults", () => {
    const labels = bldFaceletLabels(DEFAULT_BLD_SETTINGS);
    const edges: Record<string, string> = {
      U01: "A",
      U12: "B",
      U21: "C",
      U10: "D",
      L01: "E",
      L12: "F",
      L21: "G",
      L10: "H",
      F01: "I",
      F12: "J",
      F21: "K",
      F10: "L",
      R01: "M",
      R12: "N",
      R21: "O",
      R10: "P",
      B01: "Q",
      B12: "R",
      B21: "S",
      B10: "T",
      D01: "U",
      D12: "V",
      D21: "W",
      D10: "X",
    };
    const corners: Record<string, string> = {
      U00: "A",
      U02: "B",
      U22: "C",
      U20: "D",
      L00: "E",
      L02: "F",
      L22: "G",
      L20: "H",
      F00: "I",
      F02: "J",
      F22: "K",
      F20: "L",
      R00: "M",
      R02: "N",
      R22: "O",
      R20: "P",
      B00: "Q",
      B02: "R",
      B22: "S",
      B20: "T",
      D00: "U",
      D02: "V",
      D22: "W",
      D20: "X",
    };
    for (const [key, label] of Object.entries(edges)) {
      expect(labels.get(key)?.label, key).toBe(label);
    }
    for (const [key, label] of Object.entries(corners)) {
      expect(labels.get(key)?.label, key).toBe(label);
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

  it("reports the missing next target from the user's own prefix", () => {
    const scramble = "F2 B R2 U' L2 U2 B' L' F2 U' B2 U L2 U R2 F2 L2 U' L2 F";
    const settings = DEFAULT_BLD_SETTINGS;

    const complete = evaluateBld({
      scramble,
      settings,
      mode: "edges",
      edgeInput: "VPQDCKERSGHTN",
      cornerInput: "",
      parityPressed: false,
    });
    expect(complete.pass).toBe(true);

    const partial = evaluateBld({
      scramble,
      settings,
      mode: "edges",
      edgeInput: "VPQDCKERSGHT",
      cornerInput: "",
      parityPressed: false,
    });
    expect(partial.pass).toBe(false);
    expect(partial.edge.errorKind).toBe("incomplete");
    expect(partial.edge.mismatchIndex).toBe(12);
    expect(partial.edge.continuation).toEqual(["N"]);
  });

  it("judges a wrong target from the user's prefix, not a fixed memo", () => {
    const scramble = "F2 B R2 U' L2 U2 B' L' F2 U' B2 U L2 U R2 F2 L2 U' L2 F";
    const result = evaluateBld({
      scramble,
      settings: DEFAULT_BLD_SETTINGS,
      mode: "edges",
      edgeInput: "VPQDAKERSGHTN",
      cornerInput: "",
      parityPressed: false,
    });
    expect(result.pass).toBe(false);
    expect(result.edge.errorKind).toBe("wrong-target");
    expect(result.edge.mismatchIndex).toBe(4);
    expect(result.edge.continuation[0]).toBe("C");
  });

  it("marks extra targets after the set is solved", () => {
    const scramble = "F2 B R2 U' L2 U2 B' L' F2 U' B2 U L2 U R2 F2 L2 U' L2 F";
    const result = evaluateBld({
      scramble,
      settings: DEFAULT_BLD_SETTINGS,
      mode: "edges",
      edgeInput: "VPQDCKERSGHTNA",
      cornerInput: "",
      parityPressed: false,
    });
    expect(result.pass).toBe(false);
    expect(result.edge.errorKind).toBe("extra");
    expect(result.edge.mismatchIndex).toBe(13);
    expect(result.edge.continuation).toEqual([]);
  });

  it("rejects a buffer letter as a target", () => {
    const result = evaluateBld({
      scramble: "R U R' U'",
      settings: DEFAULT_BLD_SETTINGS,
      mode: "edges",
      edgeInput: "B",
      cornerInput: "",
      parityPressed: false,
    });
    expect(result.pass).toBe(false);
    expect(result.edge.invalidIndex).toBe(0);
    expect(result.edge.errorKind).toBe("invalid");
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
