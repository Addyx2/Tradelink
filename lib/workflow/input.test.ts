import { describe, expect, it } from "vitest";
import { parsePlotGeometry } from "@/lib/workflow/geojson";
import { date, optionalNumber, text } from "@/lib/workflow/input";

const form = (value: string) => {
  const data = new FormData();
  data.set("x", value);
  return data;
};
const square = [[0, 0], [1, 0], [1, 1], [0, 0]];

describe("form input", () => {
  it("rejects blank, impossible and out-of-range values", () => {
    expect(() => text(form("  "), "x", "Name")).toThrow("Name is required.");
    expect(() => date(form("2026-02-31"), "x", "ETA")).toThrow("ETA is not a valid date.");
    expect(() => optionalNumber(form("-1"), "x", "Mass")).toThrow("Mass must be a number");
    expect(() => optionalNumber(form("abc"), "x", "Mass")).toThrow("Mass must be a number");
  });

  it("reads dates as UTC", () => {
    expect(date(form("2026-12-30T06:15"), "x", "ETA").toISOString()).toBe("2026-12-30T06:15:00.000Z");
  });
});

describe("parsePlotGeometry", () => {
  it("accepts a geometry, a feature and a single-feature collection", () => {
    const polygon = { type: "Polygon", coordinates: [square] };
    const feature = { type: "Feature", properties: {}, geometry: polygon };
    for (const value of [polygon, feature, { type: "FeatureCollection", features: [feature] }]) {
      expect(parsePlotGeometry(JSON.stringify(value))).toEqual(polygon);
    }
  });

  it("rejects shapes that are not one valid plot", () => {
    const bad = (value: unknown) => () => parsePlotGeometry(JSON.stringify(value));
    expect(() => parsePlotGeometry("{")).toThrow("not valid GeoJSON");
    expect(bad(null)).toThrow("Point or Polygon");
    expect(bad({ type: "Point", coordinates: [10, 95] })).toThrow("outside the valid range");
    expect(bad({ type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1]]] })).toThrow("not closed");
    expect(bad({ type: "Polygon", coordinates: [[[0, 0], [0, 0], [0, 0], [0, 0]]] })).toThrow("three different corners");
    expect(bad({ type: "FeatureCollection", features: [] })).toThrow("exactly one feature");
  });
});
