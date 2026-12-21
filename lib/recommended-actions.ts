import type { BatchWithSupplier, Shipment, UserRole } from "@/lib/types";

const MAX_ACTIONS = 5;

function blockedBatches(batches: BatchWithSupplier[]) {
  return batches
    .filter((batch) => batch.complianceStatus === "blocked")
    .map((batch) => `Resolve the compliance block on ${batch.id} (${batch.commodity}, ${batch.forestRisk} forest risk).`);
}

function incompleteEvidence(batches: BatchWithSupplier[], verb: string) {
  return batches
    .filter((batch) => batch.complianceStatus !== "blocked" && batch.evidenceComplete < 100)
    .sort((a, b) => a.evidenceComplete - b.evidenceComplete)
    .map((batch) => `${verb} the missing evidence for ${batch.id} (${batch.evidenceComplete}% complete).`);
}

function customsHolds(shipments: Shipment[]) {
  return shipments
    .filter((shipment) => shipment.status === "customs_hold")
    .map((shipment) => `Clear the customs hold on ${shipment.id} (${shipment.route}).`);
}

function unhealthyTelemetry(shipments: Shipment[]) {
  return shipments.flatMap((shipment) => {
    // Telemetry is ordered newest first.
    const latest = shipment.telemetry[0];
    return latest && latest.status !== "healthy"
      ? [`Inspect ${shipment.id}: latest reading is ${latest.status} at ${latest.location}.`]
      : [];
  });
}

function arrivals(shipments: Shipment[]) {
  return shipments
    .filter((shipment) => shipment.status === "in_transit" || shipment.status === "at_port")
    .map((shipment) => `${shipment.id} is due in ${shipment.destination} on ${shipment.eta.slice(0, 10)}.`);
}

/** Dashboard actions for a role, built only from records that role can see. */
export function getRecommendedActions(role: UserRole, shipments: Shipment[], batches: BatchWithSupplier[]): string[] {
  const actions = {
    trademaster: () => [...blockedBatches(batches), ...customsHolds(shipments), ...unhealthyTelemetry(shipments), ...incompleteEvidence(batches, "Collect")],
    trade_officer_compliance: () => [...blockedBatches(batches), ...incompleteEvidence(batches, "Review")],
    trade_officer_inspection: () => [...unhealthyTelemetry(shipments), ...customsHolds(shipments)],
    supplier: () => incompleteEvidence(batches, "Upload"),
    client: () => arrivals(shipments),
  }[role]();

  return actions.slice(0, MAX_ACTIONS);
}
