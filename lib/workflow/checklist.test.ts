import { describe, expect, it } from "vitest";
import { completionPercent, evaluateBatch, isComplete, type BatchFacts } from "@/lib/workflow/checklist";

const now = new Date("2026-12-21T12:00:00Z");

const evidence = (category: BatchFacts["evidence"][number]["category"], change: Partial<BatchFacts["evidence"][number]> = {}) => ({
  externalId: `EV-${category}`,
  category,
  status: "VERIFIED" as const,
  expiresAt: null,
  hasFile: true,
  supplierLevel: false,
  ...change,
});

const statement: BatchFacts["statements"][number] = {
  externalId: "DDS-1",
  status: "AVAILABLE",
  operatorRole: "OPERATOR",
  commodity: "COCOA",
  referenceNumber: "REF",
  verificationNumber: "VER",
  upstreamReferences: [],
  netMassKg: 1000,
  coveredMassKg: 1000,
};

const ready: BatchFacts = {
  eudrCommodity: "COCOA",
  hsCode: "1801",
  netMassKg: 1000,
  harvestStartDate: now,
  harvestEndDate: now,
  plots: [{ externalId: "PLT-1", commodity: "COCOA", geometryType: "POLYGON", areaHectares: 7, deforestationFree: true, legalityVerified: true }],
  evidence: [evidence("GEOLOCATION"), evidence("DEFORESTATION_FREE"), evidence("LEGALITY")],
  assessment: { externalId: "RA-1", countryRisk: "STANDARD", conclusion: "NEGLIGIBLE", mitigations: [] },
  statements: [statement],
};

const failing = (change: Partial<BatchFacts>) => evaluateBatch({ ...ready, ...change }, now).filter((item) => !item.passed).map((item) => item.id);

describe("evaluateBatch", () => {
  it("passes a batch with everything in place", () => {
    const items = evaluateBatch(ready, now);
    expect(isComplete(items)).toBe(true);
    expect(completionPercent(items)).toBe(100);
  });

  it("asks only for product details outside EUDR scope", () => {
    expect(failing({ eudrCommodity: null, plots: [], evidence: [], assessment: null, statements: [] })).toEqual([]);
    expect(failing({ eudrCommodity: null, hsCode: null })).toEqual(["product"]);
  });

  it("needs a polygon over four hectares, except for cattle", () => {
    const plot = { ...ready.plots[0], geometryType: "POINT" as const };
    expect(failing({ plots: [plot] })).toEqual(["plots"]);
    expect(failing({ plots: [{ ...plot, areaHectares: 4 }] })).toEqual([]);
    expect(
      failing({ eudrCommodity: "CATTLE", plots: [{ ...plot, commodity: "CATTLE" }], statements: [{ ...statement, commodity: "CATTLE" }] }),
    ).toEqual([]);
  });

  it("does not treat unchecked or missing plots as passing", () => {
    expect(failing({ plots: [{ ...ready.plots[0], deforestationFree: null, legalityVerified: null }] })).toEqual(["deforestation", "legality"]);
    expect(failing({ plots: [] })).toEqual(["plots", "deforestation", "legality"]);
  });

  it("rejects evidence that has expired, has no file or is still waiting", () => {
    const others = [evidence("GEOLOCATION"), evidence("DEFORESTATION_FREE")];
    expect(failing({ evidence: [...others, evidence("LEGALITY", { expiresAt: now })] })).toEqual(["evidence-legality"]);
    expect(failing({ evidence: [...others, evidence("LEGALITY", { hasFile: false })] })).toEqual(["evidence-legality"]);
    expect(failing({ evidence: [...others, evidence("LEGALITY", { status: "PENDING" })] })).toEqual(["evidence-legality", "evidence-reviewed"]);
  });

  it("needs a negligible or mitigated risk with every measure closed", () => {
    const assessment = ready.assessment!;
    expect(failing({ assessment: { ...assessment, conclusion: "NON_NEGLIGIBLE" } })).toEqual(["risk"]);
    expect(failing({ assessment: { ...assessment, conclusion: "MITIGATED", mitigations: [{ status: "OPEN" }] } })).toEqual(["mitigation"]);
    expect(failing({ assessment: null })).toEqual(["risk", "mitigation"]);
  });

  it("needs a filed statement that covers the full mass", () => {
    expect(failing({ statements: [{ ...statement, status: "SUBMITTED" }] })).toEqual(["statement"]);
    expect(failing({ statements: [{ ...statement, verificationNumber: null }] })).toEqual(["statement"]);
    expect(failing({ statements: [{ ...statement, netMassKg: 999 }] })).toEqual(["statement"]);
    expect(failing({ statements: [{ ...statement, status: "WITHDRAWN" }] })).toEqual(["statement"]);
    expect(failing({ statements: [{ ...statement, commodity: "COFFEE" }] })).toEqual(["statement"]);
  });

  it("lets downstream operators rely on an upstream reference", () => {
    const downstream = { ...statement, operatorRole: "DOWNSTREAM_OPERATOR" as const, status: "DRAFT" as const, referenceNumber: null, verificationNumber: null };
    const nothing = { plots: [], evidence: [], assessment: null };
    expect(failing({ ...nothing, statements: [{ ...downstream, upstreamReferences: ["26UP"] }] })).toEqual([]);
    expect(failing({ ...nothing, statements: [downstream] })).toContain("statement");
  });
});
