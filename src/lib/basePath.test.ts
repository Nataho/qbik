import { describe, expect, it } from "vitest";
import { inferBasePath } from "./basePath";

describe("inferBasePath", () => {
  it("returns an empty base at the root and for root-level routes", () => {
    expect(inferBasePath("/")).toBe("");
    expect(inferBasePath("/blind")).toBe("");
    expect(inferBasePath("/find")).toBe("");
    expect(inferBasePath("/history")).toBe("");
    expect(inferBasePath("/account")).toBe("");
    expect(inferBasePath("/login")).toBe("");
    expect(inferBasePath("/register")).toBe("");
  });

  it("detects a mounted prefix and keeps it through route paths", () => {
    expect(inferBasePath("/qbik")).toBe("/qbik");
    expect(inferBasePath("/qbik/")).toBe("/qbik");
    expect(inferBasePath("/qbik/find")).toBe("/qbik");
    expect(inferBasePath("/qbik/blind")).toBe("/qbik");
    expect(inferBasePath("/apps/qbik/history")).toBe("/apps/qbik");
  });
});
