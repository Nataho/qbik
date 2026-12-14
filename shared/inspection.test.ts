import { describe, expect, it } from "vitest";
import {
  INSPECTION_DNF_MS,
  INSPECTION_MS,
  inspectionPenalty,
  inspectionRemainingSeconds,
} from "./inspection";

describe("inspection", () => {
  it("applies no penalty up to 15 seconds", () => {
    expect(inspectionPenalty(0)).toBe("none");
    expect(inspectionPenalty(INSPECTION_MS)).toBe("none");
  });

  it("applies +2 from 15 to 17 seconds", () => {
    expect(inspectionPenalty(INSPECTION_MS + 1)).toBe("plus2");
    expect(inspectionPenalty(INSPECTION_DNF_MS)).toBe("plus2");
  });

  it("applies DNF after 17 seconds", () => {
    expect(inspectionPenalty(INSPECTION_DNF_MS + 1)).toBe("dnf");
  });

  it("counts the remaining whole seconds", () => {
    expect(inspectionRemainingSeconds(0)).toBe(15);
    expect(inspectionRemainingSeconds(1)).toBe(15);
    expect(inspectionRemainingSeconds(1000)).toBe(14);
    expect(inspectionRemainingSeconds(14_001)).toBe(1);
    expect(inspectionRemainingSeconds(INSPECTION_MS)).toBe(0);
    expect(inspectionRemainingSeconds(INSPECTION_MS + 1)).toBe(0);
  });
});
