import { describe, expect, it } from "vitest";
import { getSafeRedirectPath } from "./form";

describe("getSafeRedirectPath", () => {
  it("keeps paths on this site", () => {
    expect(getSafeRedirectPath("/shipments/SHP-1?tab=docs")).toBe("/shipments/SHP-1?tab=docs");
  });

  it.each([undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "javascript:alert(1)"])(
    "sends %j to the dashboard",
    (value) => expect(getSafeRedirectPath(value)).toBe("/"),
  );

  it("does not produce a path that points at another site", () => {
    expect(getSafeRedirectPath("/.//evil.example")).toBe("/evil.example");
  });
});
