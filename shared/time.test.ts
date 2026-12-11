import { describe, expect, it } from "vitest";
import { formatSolve, formatTime } from "./time";

describe("formatTime", () => {
  it("shows seconds and truncated hundredths under a minute", () => {
    expect(formatTime(0)).toBe("0.00");
    expect(formatTime(9_876)).toBe("9.87");
    expect(formatTime(59_999)).toBe("59.99");
  });

  it("adds minutes and pads seconds", () => {
    expect(formatTime(60_000)).toBe("1:00.00");
    expect(formatTime(61357)).toBe("1:01.35");
    expect(formatTime(3_723_456)).toBe("62:03.45");
  });

  it("formats plus two and DNF solves", () => {
    expect(formatSolve({ rawMs: 10_000, penalty: "none" })).toBe("10.00");
    expect(formatSolve({ rawMs: 10_000, penalty: "plus2" })).toBe("12.00+");
    expect(formatSolve({ rawMs: 10_000, penalty: "dnf" })).toBe("DNF");
  });
});
