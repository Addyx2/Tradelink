import { Prisma } from "@prisma/client";
import { batchScope, documentScope, evidenceScope, plotScope, riskAssessmentScope, shipmentScope, statementScope, supplierScope } from "@/lib/access";
import type { AppSessionUser } from "@/lib/auth";
import { calculateDashboardMetrics, mapBatchRecord, mapComplianceEvidenceRecord, mapDueDiligenceStatementRecord, mapProductionPlotRecord, mapRiskAssessmentRecord, mapDocumentRecord, mapShipmentDetailsRecord, mapShipmentRecord, mapSupplierRecord } from "@/lib/mappers";
import { prisma } from "@/lib/prisma";
import type { BatchWithSupplier, DashboardMetrics, EbdlRecord, EudrOverview, Shipment, ShipmentDetails, Supplier } from "@/lib/types";

// Every function takes the signed-in user and returns only what that user may see.

function shipmentInclude(user: AppSessionUser) {
  return {
    alerts: { orderBy: { createdAt: "desc" } },
    ebdlRecord: true,
    telemetryEvents: { orderBy: { timestamp: "desc" } },
    shipmentBatches: { where: { batch: batchScope(user) }, include: { batch: { include: { supplier: true } } } },
  } satisfies Prisma.ShipmentInclude;
}

type ShipmentRow = Prisma.ShipmentGetPayload<{ include: ReturnType<typeof shipmentInclude> }>;

/** Drops linked documents the user could not open on the documents page. */
async function hideRestrictedDocuments(user: AppSessionUser, rows: ShipmentRow[]): Promise<ShipmentRow[]> {
  const linkedIds = rows.flatMap((row) => row.ebdlRecordId ?? []);
  const visible = await prisma.ebdlRecord.findMany({
    where: { AND: [documentScope(user), { id: { in: linkedIds } }] },
    select: { id: true },
  });
  const visibleIds = new Set(visible.map(({ id }) => id));

  return rows.map((row) => (row.ebdlRecordId && visibleIds.has(row.ebdlRecordId) ? row : { ...row, ebdlRecord: null }));
}

export async function listShipments(user: AppSessionUser): Promise<Shipment[]> {
  const rows = await prisma.shipment.findMany({
    where: shipmentScope(user),
    orderBy: { eta: "asc" },
    include: shipmentInclude(user),
  });

  return (await hideRestrictedDocuments(user, rows)).map(mapShipmentRecord);
}

export async function getShipmentDetails(user: AppSessionUser, id: string): Promise<ShipmentDetails | null> {
  const row = await prisma.shipment.findFirst({
    where: { AND: [shipmentScope(user), { externalId: id }] },
    include: shipmentInclude(user),
  });

  if (!row) {
    return null;
  }

  const [visibleRow] = await hideRestrictedDocuments(user, [row]);
  const details = mapShipmentDetailsRecord(visibleRow);
  return { ...details, batches: details.batches.map((batch) => hidePlotLocation(user, batch)) };
}

/** Clients do not see where a supplier's plots are. */
function hidePlotLocation(user: AppSessionUser, batch: BatchWithSupplier): BatchWithSupplier {
  return user.role === "client" ? { ...batch, coordinates: "" } : batch;
}

export async function listBatches(user: AppSessionUser): Promise<BatchWithSupplier[]> {
  const rows = await prisma.batch.findMany({
    where: batchScope(user),
    orderBy: { externalId: "asc" },
    include: { supplier: true },
  });

  return rows.map((row) => hidePlotLocation(user, mapBatchRecord(row)));
}

export async function listDocuments(user: AppSessionUser): Promise<EbdlRecord[]> {
  const rows = await prisma.ebdlRecord.findMany({
    where: documentScope(user),
    orderBy: { issueDate: "desc" },
  });

  return rows.map(mapDocumentRecord);
}

export async function listSuppliers(user: AppSessionUser): Promise<Supplier[]> {
  const rows = await prisma.supplier.findMany({
    where: supplierScope(user),
    orderBy: { name: "asc" },
  });

  return rows.map(mapSupplierRecord);
}

export async function listDashboardMetrics(user: AppSessionUser): Promise<DashboardMetrics> {
  const [shipmentRows, batchRows] = await Promise.all([listShipments(user), listBatches(user)]);
  return calculateDashboardMetrics(shipmentRows, batchRows);
}

const externalIdOnly = { select: { externalId: true } } as const;

export async function getEudrOverview(user: AppSessionUser): Promise<EudrOverview> {
  // A statement or plot can also cover another supplier's batches, so filter the links too.
  const visibleBatches = { where: { batch: batchScope(user) }, include: { batch: externalIdOnly } };
  const [statementRows, plotRows, assessmentRows, evidenceRows] = await Promise.all([
    prisma.dueDiligenceStatement.findMany({
      where: statementScope(user),
      orderBy: { externalId: "asc" },
      include: { riskAssessment: externalIdOnly, batches: visibleBatches },
    }),
    prisma.productionPlot.findMany({
      where: plotScope(user),
      orderBy: { externalId: "asc" },
      include: { supplier: externalIdOnly, batches: visibleBatches },
    }),
    prisma.eudrRiskAssessment.findMany({
      where: riskAssessmentScope(user),
      orderBy: { externalId: "asc" },
      include: { batch: externalIdOnly, mitigations: { orderBy: { dueDate: "asc" } } },
    }),
    prisma.complianceEvidence.findMany({
      where: evidenceScope(user),
      orderBy: { externalId: "asc" },
      include: { batch: externalIdOnly, plot: externalIdOnly, supplier: externalIdOnly },
    }),
  ]);

  return {
    statements: statementRows.map(mapDueDiligenceStatementRecord),
    plots: plotRows.map(mapProductionPlotRecord),
    riskAssessments: assessmentRows.map(mapRiskAssessmentRecord),
    evidence: evidenceRows.map(mapComplianceEvidenceRecord),
  };
}
