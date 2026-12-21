import type { Prisma } from "@prisma/client";
import type { Actor } from "@/lib/actor";
import { prisma } from "@/lib/prisma";
import { loadChecklist } from "@/lib/workflow/batch-state";
import { releaseBlockers } from "@/lib/workflow/records";

const storedFiles = { where: { status: "STORED" }, orderBy: { createdAt: "asc" } } satisfies Prisma.ComplianceEvidence$filesArgs;
const newestFirst = { orderBy: { createdAt: "desc" } } as const;

function visibleBatches(actor: Actor): Prisma.BatchWhereInput {
  return { organizationId: actor.organizationId, ...(actor.role === "supplier" ? { supplierId: actor.supplierId ?? "" } : {}) };
}

export async function getBatchWorkspace(actor: Actor, externalId: string) {
  const batch = await prisma.batch.findFirst({
    where: { AND: [visibleBatches(actor), { externalId }] },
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
        organizationId: actor.organizationId,
        OR: [{ batchId: batch.id }, { plotId: { in: plotIds } }, { supplierId: batch.supplierId, batchId: null, plotId: null }],
      },
      include: { files: storedFiles, plot: { select: { externalId: true } }, batch: { select: { externalId: true } } },
      ...newestFirst,
    }),
    prisma.productionPlot.findMany({
      where: { organizationId: actor.organizationId, supplierId: batch.supplierId, id: { notIn: plotIds }, commodity: batch.eudrCommodity ?? undefined },
      orderBy: { externalId: "asc" },
    }),
  ]);
  return { batch, checklist, evidence, otherPlots };
}

export function getSupplierRecord(actor: Actor, externalId: string) {
  return prisma.supplier.findFirst({
    where: { externalId, organizationId: actor.organizationId },
    include: {
      complianceEvidence: { where: { batchId: null, plotId: null }, include: { files: storedFiles }, ...newestFirst },
      batches: { orderBy: { externalId: "asc" } },
    },
  });
}

export function getShipmentRecord(actor: Actor, externalId: string) {
  return prisma.shipment.findFirst({
    where: { externalId, organizationId: actor.organizationId },
    include: { shipmentBatches: { include: { batch: true } }, ebdlRecord: true },
  });
}

export async function getReleaseState(actor: Actor, externalId: string) {
  const shipment = await prisma.shipment.findFirst({
    where: { externalId, organizationId: actor.organizationId },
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
    where: {
      externalId,
      organizationId: actor.organizationId,
      ...(actor.role === "client" ? { shipments: { some: { clientOrganizationId: actor.loginOrganizationId, releasedAt: { not: null } } } } : {}),
    },
    include: { files: storedFiles, shipments: { select: { externalId: true, releasedAt: true } } },
  });
}

/** Choices for the shipment form. */
export async function getShipmentOptions(actor: Actor) {
  const [batches, documents, clients] = await Promise.all([
    prisma.batch.findMany({ where: { organizationId: actor.organizationId }, orderBy: { externalId: "desc" } }),
    prisma.ebdlRecord.findMany({ where: { organizationId: actor.organizationId }, orderBy: { externalId: "asc" } }),
    prisma.organization.findMany({ where: { users: { some: { role: "CLIENT" } } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return { batches, documents, clients };
}

export function listSupplierOptions(actor: Actor) {
  return prisma.supplier.findMany({ where: { organizationId: actor.organizationId }, orderBy: { name: "asc" }, select: { externalId: true, name: true } });
}

export const AUDIT_PAGE_SIZE = 50;

export async function listAuditLog(actor: Actor, { entityId, page }: { entityId?: string; page: number }) {
  const where = { organizationId: actor.organizationId, ...(entityId ? { entityId } : {}) };
  const [entries, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: AUDIT_PAGE_SIZE, skip: (page - 1) * AUDIT_PAGE_SIZE }),
    prisma.auditLog.count({ where }),
  ]);
  return { entries, total };
}
