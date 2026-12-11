import { describe, expect, it } from "vitest";
import { applyScramble, faceletsToFaceletString, SOLVED_FACELET_STRING } from "../../shared/cube";
import { solveFaceletString } from "./engine";

describe("Kociemba solver bridge", () => {
  it("finds a verified solution and an inverse scramble", () => {
    const scramble = "R U R' U' F2 D B' L2 R2 U2 F D2";
    const facelets = faceletsToFaceletString(applyScramble(scramble));
    const result = solveFaceletString(facelets);

    expect(result.alreadySolved).toBe(false);
    expect(result.solution.length).toBeGreaterThan(0);
    expect(result.scramble.length).toBeGreaterThan(0);

    const rebuilt = faceletsToFaceletString(applyScramble(result.scramble));
    expect(rebuilt).toBe(facelets);
  });

  it("recognises an already solved cube", () => {
    expect(solveFaceletString(SOLVED_FACELET_STRING)).toMatchObject({
      alreadySolved: true,
      solution: "",
      scramble: "",
    });
  });

  it("rejects impossible sticker counts", () => {
    expect(() => solveFaceletString(SOLVED_FACELET_STRING.slice(0, -1) + "U")).toThrow(
      /9 times/,
    );
  });

  it("rejects a valid-count but impossible state", () => {
    const stickers = SOLVED_FACELET_STRING.split("");
    [stickers[5], stickers[14]] = [stickers[14]!, stickers[5]!];
    expect(() => solveFaceletString(stickers.join(""))).toThrow(/not a solvable/);
  });
});
