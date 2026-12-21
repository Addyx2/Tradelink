import type { Prisma } from "@prisma/client";
import type { AppSessionUser } from "@/lib/auth";
import type { UserRole } from "@/lib/types";

export const roleAccess = {
  dashboard: ["trademaster", "trade_officer_compliance", "trade_officer_inspection", "supplier", "client"],
  shipments: ["trademaster", "trade_officer_compliance", "trade_officer_inspection", "client"],
  shipmentDetail: ["trademaster", "trade_officer_compliance", "trade_officer_inspection", "client"],
  batches: ["trademaster", "trade_officer_compliance", "trade_officer_inspection", "supplier"],
  eudr: ["trademaster", "trade_officer_compliance", "trade_officer_inspection", "supplier"],
  documents: ["trademaster", "trade_officer_compliance", "client"],
  suppliers: ["trademaster", "trade_officer_compliance", "trade_officer_inspection"],
  audit: ["trademaster", "trade_officer_compliance"],
  copilot: ["trademaster", "trade_officer_compliance", "trade_officer_inspection", "supplier", "client"],
  team: ["trademaster"],
} satisfies Record<string, UserRole[]>;

// ---------------------------------------------------------------------------
// Record filters. Every query for trade data must include one of these, so each
// organization only reaches its own records. To look up one record, combine:
// where: { AND: [batchScope(user), { externalId }] }
// ---------------------------------------------------------------------------

const NOTHING = { id: { in: [] as string[] } };

function isStaff(user: AppSessionUser) {
  return user.role !== "supplier" && user.role !== "client";
}

/** Clients see their own shipments, except while customs is holding them. */
export function shipmentScope(user: AppSessionUser): Prisma.ShipmentWhereInput {
  if (isStaff(user)) {
    return { organizationId: user.organizationId };
  }

  return user.role === "client" ? { clientOrganizationId: user.organizationId, status: { not: "CUSTOMS_HOLD" } } : NOTHING;
}

/** Suppliers see their own batches. Clients see unblocked batches on their shipments. */
export function batchScope(user: AppSessionUser): Prisma.BatchWhereInput {
  if (isStaff(user)) {
    return { organizationId: user.organizationId };
  }

  return user.role === "supplier"
    ? { supplier: { accountOrganizationId: user.organizationId } }
    : { complianceStatus: { not: "BLOCKED" }, shipments: { some: { shipment: shipmentScope(user) } } };
}

/** Clients see released documents for their shipments. */
export function documentScope(user: AppSessionUser): Prisma.EbdlRecordWhereInput {
  if (user.role === "trademaster" || user.role === "trade_officer_compliance") {
    return { organizationId: user.organizationId };
  }

  return user.role === "client"
    ? { status: { not: "AWAITING_RELEASE" }, shipments: { some: { clientOrganizationId: user.organizationId } } }
    : NOTHING;
}

export function supplierScope(user: AppSessionUser): Prisma.SupplierWhereInput {
  if (isStaff(user)) {
    return { organizationId: user.organizationId };
  }

  return user.role === "supplier" ? { accountOrganizationId: user.organizationId } : NOTHING;
}

export function statementScope(user: AppSessionUser): Prisma.DueDiligenceStatementWhereInput {
  if (isStaff(user)) {
    return { organizationId: user.organizationId };
  }

  return user.role === "supplier" ? { batches: { some: { batch: batchScope(user) } } } : NOTHING;
}

export function plotScope(user: AppSessionUser): Prisma.ProductionPlotWhereInput {
  if (isStaff(user)) {
    return { organizationId: user.organizationId };
  }

  return user.role === "supplier"
    ? { OR: [{ supplier: supplierScope(user) }, { batches: { some: { batch: batchScope(user) } } }] }
    : NOTHING;
}

export function riskAssessmentScope(user: AppSessionUser): Prisma.EudrRiskAssessmentWhereInput {
  if (isStaff(user)) {
    return { organizationId: user.organizationId };
  }

  return user.role === "supplier" ? { batch: batchScope(user) } : NOTHING;
}

export function evidenceScope(user: AppSessionUser): Prisma.ComplianceEvidenceWhereInput {
  if (isStaff(user)) {
    return { organizationId: user.organizationId };
  }

  return user.role === "supplier"
    ? { OR: [{ supplier: supplierScope(user) }, { batch: batchScope(user) }, { plot: plotScope(user) }] }
    : NOTHING;
}
