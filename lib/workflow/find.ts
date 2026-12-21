import type { Actor } from "@/lib/actor";
import type { Tx } from "@/lib/workflow/context";
import { WorkflowError } from "@/lib/workflow/errors";

/** Suppliers may only reach their own records. An account with no supplier linked reaches none. */
function ownSupplier(actor: Actor) {
  return actor.role === "supplier" ? { supplierId: actor.supplierId ?? "" } : {};
}

function found<T>(record: T | null, label: string, externalId: string): T {
  if (!record) {
    throw new WorkflowError(`${label} ${externalId} was not found.`);
  }
  return record;
}

export async function findSupplier(tx: Tx, actor: Actor, externalId: string) {
  const own = actor.role === "supplier" ? { id: actor.supplierId ?? "" } : {};
  return found(await tx.supplier.findFirst({ where: { externalId, organizationId: actor.organizationId, AND: own } }), "Supplier", externalId);
}

export async function findBatch(tx: Tx, actor: Actor, externalId: string) {
  return found(await tx.batch.findFirst({ where: { externalId, organizationId: actor.organizationId, ...ownSupplier(actor) } }), "Batch", externalId);
}

export async function findPlot(tx: Tx, actor: Actor, externalId: string) {
  return found(
    await tx.productionPlot.findFirst({
      where: { externalId, organizationId: actor.organizationId, ...ownSupplier(actor) },
      include: { batches: true },
    }),
    "Plot",
    externalId,
  );
}

export async function findShipment(tx: Tx, actor: Actor, externalId: string) {
  const shipment = found(
    await tx.shipment.findFirst({ where: { externalId, organizationId: actor.organizationId }, select: { id: true } }),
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
    await tx.ebdlRecord.findFirst({ where: { externalId, organizationId: actor.organizationId }, include: { shipments: true } }),
    "Bill of lading",
    externalId,
  );
}
