import { describe, expect, it } from "vitest";
import {
  applyScramble,
  faceletStringToFacelets,
  faceletsToFaceletString,
  invertAlgorithm,
  normalizeScramble,
  SOLVED_FACELET_STRING,
  solvedFacelets,
  validateFaceletString,
} from "./cube";

function row(face: string[], index: number): string[] {
  return face.slice(index * 3, index * 3 + 3);
}

describe("cube facelets", () => {
  it("starts solved", () => {
    const facelets = solvedFacelets();
    for (const value of Object.values(facelets)) {
      expect(value).toHaveLength(9);
    }
    expect(new Set(facelets.U)).toEqual(new Set(["U"]));
    expect(new Set(facelets.F)).toEqual(new Set(["F"]));
  });

  it("moves the side top rows for a U turn", () => {
    const facelets = applyScramble("U");
    expect(row(facelets.F, 0)).toEqual(["R", "R", "R"]);
    expect(row(facelets.R, 0)).toEqual(["B", "B", "B"]);
    expect(row(facelets.B, 0)).toEqual(["L", "L", "L"]);
    expect(row(facelets.L, 0)).toEqual(["F", "F", "F"]);
  });

  it("moves the side right column for an R turn", () => {
    const facelets = applyScramble("R");
    expect(row(facelets.F, 0)[2]).toBe("D");
    expect(row(facelets.U, 0)[2]).toBe("F");
    expect(row(facelets.B, 0)[0]).toBe("U");
    expect(row(facelets.D, 0)[2]).toBe("B");
  });

  it("returns to solved after four turns", () => {
    for (const move of ["U", "D", "R", "L", "F", "B"]) {
      const facelets = applyScramble(`${move} ${move} ${move} ${move}`);
      expect(facelets).toEqual(solvedFacelets());
    }
  });

  it("cancels a scramble with its inverse", () => {
    const scramble = "R U R' U' F2 D B' L2";
    const inverse = scramble
      .split(" ")
      .reverse()
      .map((move) => (move.endsWith("'") ? move.slice(0, -1) : move.endsWith("2") ? move : `${move}'`))
      .join(" ");
    expect(applyScramble(`${scramble} ${inverse}`)).toEqual(solvedFacelets());
  });

  it("ignores unknown tokens instead of crashing", () => {
    expect(applyScramble("R x U2")).toEqual(applyScramble("R U2"));
  });
});

describe("facelet strings", () => {
  it("round-trips a state through the 54-character format", () => {
    const facelets = applyScramble("R U R' U' F2 D");
    const value = faceletsToFaceletString(facelets);
    expect(value).toHaveLength(54);
    expect(faceletStringToFacelets(value)).toEqual(facelets);
  });

  it("accepts the solved string and rejects wrong counts or centers", () => {
    expect(validateFaceletString(SOLVED_FACELET_STRING)).toBeNull();
    expect(validateFaceletString(SOLVED_FACELET_STRING.slice(0, -1) + "U")).toContain("9 times");
    const wrongCenter = SOLVED_FACELET_STRING.split("");
    [wrongCenter[4], wrongCenter[13]] = [wrongCenter[13]!, wrongCenter[4]!];
    expect(validateFaceletString(wrongCenter.join(""))).toContain("centre");
    expect(validateFaceletString("too short")).not.toBeNull();
  });

  it("normalizes valid scrambles and rejects rotations", () => {
    expect(normalizeScramble("  R  U R' U' F2  ")).toBe("R U R' U' F2");
    expect(normalizeScramble("R x U2")).toBeNull();
    expect(normalizeScramble("R2' U")).toBeNull();
    expect(normalizeScramble("")).toBe("");
  });

  it("inverts an algorithm by reversing moves and flipping turns", () => {
    expect(invertAlgorithm("R U R' U' F2")).toBe("F2 U R U' R'");
    expect(invertAlgorithm("")).toBe("");
  });
});
