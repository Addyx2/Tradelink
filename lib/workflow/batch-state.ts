import { Prisma } from "@prisma/client";
import type { AppSessionUser as Actor } from "@/lib/auth";
import { completionPercent, evaluateBatch, type BatchFacts, type ChecklistItem } from "@/lib/workflow/checklist";
import { audit, type Tx } from "@/lib/workflow/context";
import { WorkflowError } from "@/lib/workflow/errors";

const evidenceSelect = {
  externalId: true,
  category: true,
  status: true,
  expiresAt: true,
  _count: { select: { files: { where: { status: "STORED" } } } },
} satisfies Prisma.ComplianceEvidenceSelect;

const factsInclude = {
  plots: { include: { plot: { include: { evidence: { select: evidenceSelect } } } } },
  evidence: { select: evidenceSelect },
  supplier: { select: { complianceEvidence: { where: { batchId: null, plotId: null }, select: evidenceSelect } } },
  riskAssessments: { orderBy: { createdAt: "desc" }, take: 1, include: { mitigations: { select: { status: true } } } },
  statements: { include: { statement: { include: { batches: { include: { batch: { select: { netMassKg: true } } } } } } } },
} satisfies Prisma.BatchInclude;

/** Works out the release checklist for a batch from what is stored right now. */
export async function loadChecklist(tx: Tx, batchId: string, now = new Date()): Promise<ChecklistItem[]> {
  const batch = await tx.batch.findUniqueOrThrow({ where: { id: batchId }, include: factsInclude });

  const evidence = new Map<string, BatchFacts["evidence"][number]>();
  const collect = (rows: typeof batch.evidence, supplierLevel: boolean) => {
    for (const { _count, ...row } of rows) {
      evidence.set(row.externalId, { ...row, hasFile: _count.files > 0, supplierLevel });
    }
  };
  collect(batch.supplier.complianceEvidence, true);
  batch.plots.forEach(({ plot }) => collect(plot.evidence, false));
  collect(batch.evidence, false);

  return evaluateBatch(
    {
      ...batch,
      plots: batch.plots.map(({ plot }) => plot),
      evidence: [...evidence.values()],
      assessment: batch.riskAssessments[0] ?? null,
      statements: batch.statements.map(({ statement }) => ({
        ...statement,
        coveredMassKg: statement.batches.reduce((total, row) => total + (row.batch.netMassKg ?? 0), 0),
      })),
    },
    now,
  );
}

/** Locks batches, in a fixed order, so that a change cannot slip in while one is being approved or released. */
export async function lockBatches(tx: Tx, batchIds: string[]) {
  if (batchIds.length > 0) {
    await tx.$queryRaw`SELECT id FROM "Batch" WHERE id IN (${Prisma.join([...batchIds].sort())}) ORDER BY id FOR UPDATE`;
  }
}

/** Refuses a change to anything a released shipment relies on. Call before writing. */
export async function assertBatchesEditable(tx: Tx, batchIds: string[]) {
  await lockBatches(tx, batchIds);
  const released = await tx.shipmentBatch.findFirst({
    where: { batchId: { in: batchIds }, shipment: { releasedAt: { not: null } } },
    include: { shipment: { select: { externalId: true } }, batch: { select: { externalId: true } } },
  });
  if (released) {
    throw new WorkflowError(
      `${released.batch.externalId} is on released shipment ${released.shipment.externalId}. Withdraw that release before changing it.`,
    );
  }
}

/**
 * Refreshes the stored progress of batches after something they depend on changed. An approval only covers
 * the facts it was given for, so an approved batch goes back to review.
 */
export async function batchesChanged(tx: Tx, actor: Actor, batchIds: string[], reason: string) {
  await lockBatches(tx, batchIds);
  for (const batchId of [...batchIds].sort()) {
    const checklist = await loadChecklist(tx, batchId);
    const batch = await tx.batch.findUniqueOrThrow({ where: { id: batchId } });
    const wasApproved = batch.complianceStatus === "READY";

    await tx.batch.update({
      where: { id: batchId },
      data: { evidenceComplete: completionPercent(checklist), ...(wasApproved ? { complianceStatus: "REVIEW" } : {}) },
    });

    if (wasApproved) {
      await tx.batchApproval.create({
        data: {
          batchId,
          decision: "REVOKED",
          note: reason,
          checklist: checklist as unknown as Prisma.InputJsonValue,
          decidedBy: actor.name,
          decidedById: actor.id,
          organizationId: actor.operatorOrganizationId,
        },
      });
      await audit(tx, actor, {
        action: "batch.approval_revoked",
        entityType: "batch",
        entityId: batch.externalId,
        summary: `Approval of ${batch.externalId} lapsed: ${reason}`,
      });
    }
    await refreshSupplier(tx, batch.supplierId);
  }
}

/** Updates progress only, for changes that cannot weaken an existing approval. */
export async function refreshProgress(tx: Tx, batchIds: string[]) {
  await lockBatches(tx, batchIds);
  for (const batchId of [...batchIds].sort()) {
    const evidenceComplete = completionPercent(await loadChecklist(tx, batchId));
    await tx.batch.update({ where: { id: batchId }, data: { evidenceComplete } });
  }
}

export async function refreshSupplier(tx: Tx, supplierId: string) {
  const [total, ready] = await Promise.all([
    tx.batch.count({ where: { supplierId } }),
    tx.batch.count({ where: { supplierId, complianceStatus: "READY" } }),
  ]);
  await tx.supplier.update({
    where: { id: supplierId },
    data: { activeBatches: total, compliancePassRate: total ? Math.round((ready / total) * 100) : 0 },
  });
}
