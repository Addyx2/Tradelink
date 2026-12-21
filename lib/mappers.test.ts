import { describe, expect, it } from "vitest";
import { batches, shipments } from "@/lib/data";
import { calculateDashboardMetrics } from "@/lib/mappers";

describe("calculateDashboardMetrics", () => {
  it("returns zeroes, not NaN, for an empty database", () => {
    expect(calculateDashboardMetrics([], [])).toEqual({
      activeShipments: 0,
      eudrReadyRate: 0,
      telemetryHealthyRate: 0,
      atRiskShipments: 0,
      evidenceCompletionRate: 0,
    });
  });

  it("derives rates from the records", () => {
    expect(calculateDashboardMetrics(shipments, batches)).toEqual({
      activeShipments: 3,
      eudrReadyRate: 33,
      telemetryHealthyRate: 74,
      atRiskShipments: 2,
      evidenceCompletionRate: 77,
    });
  });
});
