import { describe, expect, it, vi } from "vitest";
import { planBaseline, shouldMigrate } from "./migrate-plan.mjs";

const snapshots = ["1_baseline", "2_eudr"];
const matching = (...names: string[]) => (name: string) => names.includes(name);

describe("shouldMigrate", () => {
  it("migrates only production by default", () => {
    expect(shouldMigrate({ VERCEL_ENV: "production" })).toBe(true);
    expect(shouldMigrate({ VERCEL_ENV: "preview" })).toBe(false);
    expect(shouldMigrate({})).toBe(false);
  });

  it("migrates previews once they have their own database", () => {
    expect(shouldMigrate({ VERCEL_ENV: "preview", PREVIEW_DATABASE_IS_ISOLATED: "true" })).toBe(true);
  });
});

describe("planBaseline", () => {
  it("records nothing for an empty database", () => {
    expect(planBaseline({ hasTables: false, applied: [], snapshots, matches: matching() })).toEqual({ resolve: [] });
  });

  it("records only the baseline when the EUDR tables are missing", () => {
    const plan = planBaseline({ hasTables: true, applied: [], snapshots, matches: matching("1_baseline") });
    expect(plan).toEqual({ resolve: ["1_baseline"] });
  });

  it("records both when a preview build already created the EUDR tables", () => {
    const plan = planBaseline({ hasTables: true, applied: [], snapshots, matches: matching("2_eudr") });
    expect(plan).toEqual({ resolve: snapshots });
  });

  it("stops when an unmigrated database matches no snapshot", () => {
    const plan = planBaseline({ hasTables: true, applied: [], snapshots, matches: matching() });
    expect(plan.resolve).toEqual([]);
    expect(plan.error).toBeDefined();
  });

  it("does not inspect the schema once every snapshot is recorded", () => {
    const matches = vi.fn();
    expect(planBaseline({ hasTables: true, applied: snapshots, snapshots, matches })).toEqual({ resolve: [] });
    expect(matches).not.toHaveBeenCalled();
  });
});
