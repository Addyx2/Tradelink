import { batchScope, documentScope, plotScope, shipmentScope, supplierScope } from "@/lib/access";
import type { AppSessionUser as Actor } from "@/lib/auth";
import type { Tx } from "@/lib/workflow/context";
import { WorkflowError } from "@/lib/workflow/errors";

/*
 * Looks records up within what the person may see. Whether they may change them is checked separately,
 * by the permission passed to change().
 */

function found<T>(record: T | null, label: string, externalId: string): T {
  if (!record) {
    throw new WorkflowError(`${label} ${externalId} was not found.`);
  }
  return record;
}

export async function findSupplier(tx: Tx, actor: Actor, externalId: string) {
  return found(await tx.supplier.findFirst({ where: { AND: [supplierScope(actor), { externalId }] } }), "Supplier", externalId);
}

export async function findBatch(tx: Tx, actor: Actor, externalId: string) {
  return found(await tx.batch.findFirst({ where: { AND: [batchScope(actor), { externalId }] } }), "Batch", externalId);
}

export async function findPlot(tx: Tx, actor: Actor, externalId: string) {
  return found(
    await tx.productionPlot.findFirst({
      where: { AND: [plotScope(actor), { externalId }] },
      include: { batches: true },
    }),
    "Plot",
    externalId,
  );
}

export async function findShipment(tx: Tx, actor: Actor, externalId: string) {
  const shipment = found(
    await tx.shipment.findFirst({ where: { AND: [shipmentScope(actor), { externalId }] }, select: { id: true } }),
    "Shipment",
    externalId,
  );
  await tx.$queryRaw`SELECT id FROM "Shipment" WHERE id = ${shipment.id} FOR UPDATE`;
  return tx.shipment.findUniqueOrThrow({
    where: { id: shipment.id },
    include: { shipmentBatches: { include: { batch: true } }, ebdlRecord: true },
  });
}

export async function findEbdl(tx: Tx, actor: Actor, externalId: string) {
  return found(
    await tx.ebdlRecord.findFirst({ where: { AND: [documentScope(actor), { externalId }] }, include: { shipments: true } }),
    "Bill of lading",
    externalId,
  );
}
