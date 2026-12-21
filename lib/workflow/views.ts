import type { Prisma } from "@prisma/client";
import { batchScope, documentScope, shipmentScope, supplierScope } from "@/lib/access";
import type { AppSessionUser as Actor } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadChecklist } from "@/lib/workflow/batch-state";
import { releaseBlockers } from "@/lib/workflow/records";

const storedFiles = { where: { status: "STORED" }, orderBy: { createdAt: "asc" } } satisfies Prisma.ComplianceEvidence$filesArgs;
const newestFirst = { orderBy: { createdAt: "desc" } } as const;

export async function getBatchWorkspace(actor: Actor, externalId: string) {
  const batch = await prisma.batch.findFirst({
    where: { AND: [batchScope(actor), { externalId }] },
    include: {
      supplier: true,
      plots: { include: { plot: true }, orderBy: { plot: { externalId: "asc" } } },
      riskAssessments: { ...newestFirst, include: { mitigations: { orderBy: { createdAt: "asc" } } } },
      statements: { include: { statement: true }, orderBy: { statement: { createdAt: "desc" } } },
      approvals: newestFirst,
      shipments: { include: { shipment: { select: { externalId: true, releasedAt: true } } } },
    },
  });
  if (!batch) {
    return null;
  }
  const plotIds = batch.plots.map(({ plotId }) => plotId);
  const [checklist, evidence, otherPlots] = await Promise.all([
    loadChecklist(prisma, batch.id),
    prisma.complianceEvidence.findMany({
      where: {
        organizationId: batch.organizationId,
        OR: [{ batchId: batch.id }, { plotId: { in: plotIds } }, { supplierId: batch.supplierId, batchId: null, plotId: null }],
      },
      include: { files: storedFiles, plot: { select: { externalId: true } }, batch: { select: { externalId: true } } },
      ...newestFirst,
    }),
    prisma.productionPlot.findMany({
      where: { organizationId: batch.organizationId, supplierId: batch.supplierId, id: { notIn: plotIds }, commodity: batch.eudrCommodity ?? undefined },
      orderBy: { externalId: "asc" },
    }),
  ]);
  return { batch, checklist, evidence, otherPlots };
}

export function getSupplierRecord(actor: Actor, externalId: string) {
  return prisma.supplier.findFirst({
    where: { AND: [supplierScope(actor), { externalId }] },
    include: {
      complianceEvidence: { where: { batchId: null, plotId: null }, include: { files: storedFiles }, ...newestFirst },
      batches: { orderBy: { externalId: "asc" } },
    },
  });
}

export function getShipmentRecord(actor: Actor, externalId: string) {
  return prisma.shipment.findFirst({
    where: { AND: [shipmentScope(actor), { externalId }] },
    include: { shipmentBatches: { include: { batch: true } }, ebdlRecord: true },
  });
}

export async function getReleaseState(actor: Actor, externalId: string) {
  const shipment = await prisma.shipment.findFirst({
    where: { AND: [shipmentScope(actor), { externalId }] },
    select: { id: true, status: true, releasedAt: true, releasedBy: true },
  });
  if (!shipment) {
    return null;
  }
  // Checking locks the batches briefly, so it runs in its own transaction.
  const blockers = shipment.releasedAt ? [] : await prisma.$transaction((tx) => releaseBlockers(tx, shipment.id));
  return { ...shipment, blockers };
}

export function getEbdlRecord(actor: Actor, externalId: string) {
  return prisma.ebdlRecord.findFirst({
    where: { AND: [documentScope(actor), { externalId }] },
    include: { files: storedFiles, shipments: { select: { externalId: true, releasedAt: true } } },
  });
}

/** Choices for the shipment form. */
export async function getShipmentOptions(actor: Actor) {
  const [batches, documents, clients] = await Promise.all([
    prisma.batch.findMany({ where: batchScope(actor), orderBy: { externalId: "desc" } }),
    prisma.ebdlRecord.findMany({ where: documentScope(actor), orderBy: { externalId: "asc" } }),
    prisma.organization.findMany({ where: { managedById: actor.operatorOrganizationId, users: { some: { role: "CLIENT" } } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return { batches, documents, clients };
}

export function listSupplierOptions(actor: Actor) {
  return prisma.supplier.findMany({ where: supplierScope(actor), orderBy: { name: "asc" }, select: { externalId: true, name: true } });
}

export const AUDIT_PAGE_SIZE = 50;

export async function listAuditLog(actor: Actor, { entityId, page }: { entityId?: string; page: number }) {
  const where = { organizationId: actor.operatorOrganizationId, ...(entityId ? { relatedIds: { has: entityId } } : {}) };
  const [entries, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: AUDIT_PAGE_SIZE, skip: (page - 1) * AUDIT_PAGE_SIZE }),
    prisma.auditLog.count({ where }),
  ]);
  return { entries, total };
}
