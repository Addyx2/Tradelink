import { describe, expect, it } from "vitest";
import { batches, shipments, suppliers } from "@/lib/data";
import { getRecommendedActions } from "@/lib/recommended-actions";
import type { UserRole } from "@/lib/types";

const roles: UserRole[] = ["trademaster", "trade_officer_compliance", "trade_officer_inspection", "supplier", "client"];
const batchRows = batches.map((batch) => ({
  ...batch,
  supplier: suppliers.find((supplier) => supplier.id === batch.supplierId) ?? null,
}));

describe("getRecommendedActions", () => {
  it.each(roles)("shows %s nothing when there are no records", (role) => {
    expect(getRecommendedActions(role, [], [])).toEqual([]);
  });

  it("puts blocked batches first for compliance", () => {
    const actions = getRecommendedActions("trade_officer_compliance", shipments, batchRows);
    expect(actions[0]).toContain("BAT-2403");
    expect(actions[0]).toContain("compliance block");
  });

  it("only flags shipments whose latest reading is unhealthy", () => {
    const actions = getRecommendedActions("trade_officer_inspection", shipments, batchRows).join(" ");
    expect(actions).toContain("Inspect SHP-1002");
    expect(actions).not.toContain("SHP-1001");
  });

  it("does not show clients internal compliance details", () => {
    expect(getRecommendedActions("client", shipments, batchRows).join(" ")).not.toMatch(/BAT-|risk|compliance/);
  });
});
