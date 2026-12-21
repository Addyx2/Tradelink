import { EbdlStatus, EudrCommodity, ForestRisk, ShipmentStatus } from "@prisma/client";
import type { AppSessionUser as Actor } from "@/lib/auth";
import { assertBatchesEditable, batchesChanged, loadChecklist, lockBatches, refreshProgress, refreshSupplier } from "@/lib/workflow/batch-state";
import { audit, change, diff, nextExternalId, type Tx } from "@/lib/workflow/context";
import { WorkflowError } from "@/lib/workflow/errors";
import { attachFiles } from "@/lib/workflow/files";
import { findBatch, findEbdl, findShipment, findSupplier } from "@/lib/workflow/find";
import { choice, date, list, optionalChoice, optionalDate, optionalNumber, optionalText, text } from "@/lib/workflow/input";

// --- Suppliers -------------------------------------------------------------

function readSupplier(form: FormData) {
  return {
    name: text(form, "name", "Name", 200),
    country: text(form, "country", "Country", 100),
    trustScore: Math.round(optionalNumber(form, "trustScore", "Trust score", { max: 100 }) ?? 0),
  };
}

export async function createSupplier(actor: Actor, form: FormData) {
  const data = readSupplier(form);
  return change(actor, "manageSuppliers", async (tx) => {
    const externalId = await nextExternalId(tx, actor.operatorOrganizationId, "SUP");
    await tx.supplier.create({ data: { ...data, externalId, organizationId: actor.operatorOrganizationId } });
    await audit(tx, actor, { action: "supplier.created", entityType: "supplier", entityId: externalId, summary: `Added supplier ${data.name}`, details: data });
    return externalId;
  });
}

export async function updateSupplier(actor: Actor, externalId: string, form: FormData) {
  const data = readSupplier(form);
  return change(actor, "manageSuppliers", async (tx) => {
    const supplier = await findSupplier(tx, actor, externalId);
    const changes = diff(supplier, data);
    if (Object.keys(changes).length > 0) {
      await tx.supplier.update({ where: { id: supplier.id }, data });
      await audit(tx, actor, { action: "supplier.updated", entityType: "supplier", entityId: externalId, summary: `Edited ${Object.keys(changes).join(", ")} on ${externalId}`, details: changes });
    }
    return externalId;
  });
}

// --- Batches ---------------------------------------------------------------

function readBatch(form: FormData) {
  const data = {
    commodity: text(form, "commodity", "Commodity", 200),
    volume: text(form, "volume", "Volume", 100),
    originCountry: text(form, "originCountry", "Country of origin", 100),
    coordinates: optionalText(form, "coordinates", "Coordinates", 100) ?? "",
    forestRisk: choice(form, "forestRisk", "Forest risk", ForestRisk),
    eudrCommodity: optionalChoice(form, "eudrCommodity", "EUDR commodity", EudrCommodity),
    hsCode: optionalText(form, "hsCode", "HS code", 10),
    netMassKg: optionalNumber(form, "netMassKg", "Net mass"),
    harvestStartDate: optionalDate(form, "harvestStartDate", "Production start date"),
    harvestEndDate: optionalDate(form, "harvestEndDate", "Production end date"),
  };
  if (data.hsCode && !/^\d{4,10}$/.test(data.hsCode)) {
    throw new WorkflowError("HS code must be 4 to 10 digits, without dots or spaces.");
  }
  if (data.harvestStartDate && data.harvestEndDate && data.harvestStartDate > data.harvestEndDate) {
    throw new WorkflowError("Production cannot end before it starts.");
  }
  return data;
}

export async function createBatch(actor: Actor, form: FormData) {
  const data = readBatch(form);
  const supplierRef = text(form, "supplierId", "Supplier");
  return change(actor, "manageBatches", async (tx) => {
    const supplier = await findSupplier(tx, actor, supplierRef);
    const externalId = await nextExternalId(tx, actor.operatorOrganizationId, "BAT");
    const batch = await tx.batch.create({
      data: { ...data, externalId, complianceStatus: "REVIEW", supplierId: supplier.id, organizationId: actor.operatorOrganizationId },
    });
    await audit(tx, actor, {
      action: "batch.created",
      entityType: "batch",
      entityId: externalId,
      related: [supplierRef],
      summary: `Added batch ${externalId} from ${supplier.name}`,
      details: diff({}, { ...data, supplier: supplierRef }),
    });
    await refreshProgress(tx, [batch.id]);
    await refreshSupplier(tx, supplier.id);
    return externalId;
  });
}

export async function updateBatch(actor: Actor, externalId: string, form: FormData) {
  const data = readBatch(form);
  const supplierRef = text(form, "supplierId", "Supplier");
  return change(actor, "manageBatches", async (tx) => {
    const { id } = await findBatch(tx, actor, externalId);
    await assertBatchesEditable(tx, [id]);
    const batch = await tx.batch.findUniqueOrThrow({ where: { id } });
    const supplier = await findSupplier(tx, actor, supplierRef);
    const changes = diff(batch, { ...data, supplierId: supplier.id });
    if (Object.keys(changes).length > 0) {
      await tx.batch.update({ where: { id }, data: { ...data, supplierId: supplier.id } });
      const fields = Object.keys(changes).join(", ");
      await audit(tx, actor, { action: "batch.updated", entityType: "batch", entityId: externalId, summary: `Edited ${fields} on ${externalId}`, details: changes });
      await batchesChanged(tx, actor, [id], `batch details were edited (${fields})`);
      if (batch.supplierId !== supplier.id) {
        await refreshSupplier(tx, batch.supplierId);
      }
    }
    return externalId;
  });
}

// --- Shipments -------------------------------------------------------------

function readShipment(form: FormData) {
  const origin = text(form, "origin", "Origin", 200);
  const destination = text(form, "destination", "Destination", 200);
  return {
    origin,
    destination,
    route: `${origin} → ${destination}`,
    eta: date(form, "eta", "ETA"),
    carrier: text(form, "carrier", "Carrier", 200),
    vehicle: text(form, "vehicle", "Vessel or vehicle", 200),
    riskScore: Math.round(optionalNumber(form, "riskScore", "Risk score", { max: 100 }) ?? 0),
  };
}

async function resolveShipmentLinks(tx: Tx, actor: Actor, form: FormData, shipmentId?: string) {
  const batches = [];
  for (const ref of list(form, "batchIds")) {
    batches.push(await findBatch(tx, actor, ref));
  }
  const ebdlRef = optionalText(form, "ebdlId", "Bill of lading");
  const ebdl = ebdlRef ? await findEbdl(tx, actor, ebdlRef) : null;
  if (ebdl) {
    await assertEbdlEditable(tx, ebdl.id);
    // Releasing a shipment issues its bill of lading, so two shipments cannot share one.
    const other = await tx.shipment.findFirst({ where: { ebdlRecordId: ebdl.id, id: { not: shipmentId } } });
    if (other) {
      throw new WorkflowError(`${ebdl.externalId} already belongs to shipment ${other.externalId}.`);
    }
  }
  const clientRef = optionalText(form, "clientOrganizationId", "Client");
  const client = clientRef ? await tx.organization.findFirst({ where: { id: clientRef, managedById: actor.operatorOrganizationId, users: { some: { role: "CLIENT" } } } }) : null;
  if (clientRef && !client) {
    throw new WorkflowError("That client was not found.");
  }
  return { batches, ebdl, client };
}

export async function createShipment(actor: Actor, form: FormData) {
  const data = readShipment(form);
  return change(actor, "manageShipments", async (tx) => {
    const { batches, ebdl, client } = await resolveShipmentLinks(tx, actor, form);
    const externalId = await nextExternalId(tx, actor.operatorOrganizationId, "SHP");
    await tx.shipment.create({
      data: {
        ...data,
        externalId,
        status: "AT_PORT",
        organizationId: actor.operatorOrganizationId,
        clientOrganizationId: client?.id ?? null,
        ebdlRecordId: ebdl?.id ?? null,
        shipmentBatches: { create: batches.map((batch) => ({ batchId: batch.id })) },
      },
    });
    await audit(tx, actor, {
      action: "shipment.created",
      entityType: "shipment",
      entityId: externalId,
      related: [...batches, ...(ebdl ? [ebdl] : [])].map((record) => record.externalId),
      summary: `Added shipment ${externalId}, ${data.route}`,
      details: diff({}, { ...data, batches: batches.map((batch) => batch.externalId).join(", "), ebdl: ebdl?.externalId ?? null, client: client?.name ?? null }),
    });
    return externalId;
  });
}

export async function updateShipment(actor: Actor, externalId: string, form: FormData) {
  const data = readShipment(form);
  return change(actor, "manageShipments", async (tx) => {
    const shipment = await findShipment(tx, actor, externalId);
    if (shipment.releasedAt) {
      throw new WorkflowError(`${externalId} has been released. Withdraw the release before editing it.`);
    }
    const { batches, ebdl, client } = await resolveShipmentLinks(tx, actor, form, shipment.id);
    const next = { ...data, clientOrganizationId: client?.id ?? null, ebdlRecordId: ebdl?.id ?? null };
    const refs = (rows: Array<{ externalId: string }>) => rows.map((row) => row.externalId).sort().join(", ");
    const changes = diff({ ...shipment, batches: refs(shipment.shipmentBatches.map(({ batch }) => batch)) }, { ...next, batches: refs(batches) });
    if (Object.keys(changes).length > 0) {
      await tx.shipmentBatch.deleteMany({ where: { shipmentId: shipment.id } });
      await tx.shipment.update({
        where: { id: shipment.id },
        data: { ...next, shipmentBatches: { create: batches.map((batch) => ({ batchId: batch.id })) } },
      });
      await audit(tx, actor, { action: "shipment.updated", entityType: "shipment", entityId: externalId, related: [...batches, ...shipment.shipmentBatches.map(({ batch }) => batch), ...(ebdl ? [ebdl] : [])].map((record) => record.externalId), summary: `Edited ${Object.keys(changes).join(", ")} on ${externalId}`, details: changes });
    }
    return externalId;
  });
}

export async function updateShipmentStatus(actor: Actor, externalId: string, form: FormData) {
  const status = choice(form, "status", "Status", ShipmentStatus);
  const note = optionalText(form, "note", "Note", 500);
  return change(actor, "updateShipmentStatus", async (tx) => {
    const shipment = await findShipment(tx, actor, externalId);
    if (status === "DELIVERED" && !shipment.releasedAt) {
      throw new WorkflowError(`${externalId} must be released before it can be marked delivered.`);
    }
    if (status !== shipment.status) {
      await tx.shipment.update({ where: { id: shipment.id }, data: { status } });
    }
    if (note) {
      await tx.shipmentAlert.create({ data: { shipmentId: shipment.id, message: note } });
    }
    if (status !== shipment.status || note) {
      await audit(tx, actor, {
        action: "shipment.status_changed",
        entityType: "shipment",
        entityId: externalId,
        summary: status === shipment.status ? `Added a note to ${externalId}` : `Moved ${externalId} to ${status.toLowerCase().replaceAll("_", " ")}`,
        details: { from: shipment.status, to: status, note },
      });
    }
    return externalId;
  });
}

// --- Release ---------------------------------------------------------------

export async function releaseShipment(actor: Actor, externalId: string) {
  return change(actor, "releaseShipment", async (tx) => {
    const shipment = await findShipment(tx, actor, externalId);
    if (shipment.releasedAt) {
      throw new WorkflowError(`${externalId} is already released.`);
    }
    const blockers = await releaseBlockers(tx, shipment.id);
    if (blockers.length > 0) {
      throw new WorkflowError(`${externalId} cannot be released yet. ${blockers.join(" ")}`);
    }
    await tx.shipment.update({ where: { id: shipment.id }, data: { releasedAt: new Date(), releasedBy: actor.name } });
    await tx.ebdlRecord.update({ where: { id: shipment.ebdlRecordId! }, data: { status: "ISSUED" } });
    await audit(tx, actor, {
      action: "shipment.released",
      entityType: "shipment",
      entityId: externalId,
      related: [...shipment.shipmentBatches.map(({ batch }) => batch.externalId), shipment.ebdlRecord!.externalId],
      summary: `Released ${externalId} with ${shipment.ebdlRecord!.externalId}`,
      details: { batches: shipment.shipmentBatches.map(({ batch }) => batch.externalId), ebdl: shipment.ebdlRecord!.externalId },
    });
    return externalId;
  });
}

export async function withdrawRelease(actor: Actor, externalId: string, form: FormData) {
  const reason = text(form, "reason", "Reason", 500);
  return change(actor, "releaseShipment", async (tx) => {
    const shipment = await findShipment(tx, actor, externalId);
    if (!shipment.releasedAt) {
      throw new WorkflowError(`${externalId} is not released.`);
    }
    await tx.shipment.update({ where: { id: shipment.id }, data: { releasedAt: null, releasedBy: null } });
    if (shipment.ebdlRecordId) {
      await tx.ebdlRecord.update({ where: { id: shipment.ebdlRecordId }, data: { status: "AWAITING_RELEASE" } });
    }
    await audit(tx, actor, { action: "shipment.release_withdrawn", entityType: "shipment", entityId: externalId, related: [...shipment.shipmentBatches.map(({ batch }) => batch.externalId), ...(shipment.ebdlRecord ? [shipment.ebdlRecord.externalId] : [])], summary: `Withdrew the release of ${externalId}: ${reason}`, details: { reason } });
    return externalId;
  });
}

/** What still stops a shipment being released, in words. Rechecks every batch, since evidence can expire after approval. */
export async function releaseBlockers(tx: Tx, shipmentId: string): Promise<string[]> {
  const links = await tx.shipmentBatch.findMany({ where: { shipmentId }, select: { batchId: true } });
  await lockBatches(tx, links.map(({ batchId }) => batchId));
  const shipment = await tx.shipment.findUniqueOrThrow({
    where: { id: shipmentId },
    include: {
      ebdlRecord: { include: { _count: { select: { files: { where: { status: "STORED" } } } } } },
      shipmentBatches: { include: { batch: { include: { approvals: { orderBy: { createdAt: "desc" }, take: 1 } } } } },
    },
  });

  const blockers: string[] = [];
  if (shipment.status === "CUSTOMS_HOLD") {
    blockers.push("It is on customs hold.");
  }
  if (shipment.shipmentBatches.length === 0) {
    blockers.push("No batches are linked.");
  }
  for (const { batch } of shipment.shipmentBatches) {
    if (batch.complianceStatus !== "READY" || batch.approvals[0]?.decision !== "APPROVED") {
      blockers.push(`${batch.externalId} has not been approved by compliance.`);
      continue;
    }
    const failing = (await loadChecklist(tx, batch.id)).filter((item) => !item.passed);
    if (failing.length > 0) {
      blockers.push(`${batch.externalId} no longer passes: ${failing.map((item) => item.label.toLowerCase()).join(", ")}.`);
    }
  }
  if (!shipment.ebdlRecord) {
    blockers.push("No bill of lading is linked.");
  } else if (shipment.ebdlRecord._count.files === 0) {
    blockers.push(`${shipment.ebdlRecord.externalId} has no document attached.`);
  }
  return blockers;
}

// --- Bills of lading -------------------------------------------------------

async function assertEbdlEditable(tx: Tx, ebdlId: string) {
  // The row lock pairs with the update in releaseShipment, so an edit and a release cannot overlap.
  await tx.$queryRaw`SELECT id FROM "EbdlRecord" WHERE id = ${ebdlId} FOR UPDATE`;
  const released = await tx.shipment.findFirst({ where: { ebdlRecordId: ebdlId, releasedAt: { not: null } } });
  if (released) {
    throw new WorkflowError(`This bill of lading belongs to released shipment ${released.externalId}. Withdraw that release first.`);
  }
}

function readEbdl(form: FormData) {
  return {
    issueDate: date(form, "issueDate", "Issue date"),
    version: text(form, "version", "Version", 20),
    shipper: text(form, "shipper", "Shipper", 200),
    consignee: text(form, "consignee", "Consignee", 200),
    carrier: text(form, "carrier", "Carrier", 200),
    cargo: text(form, "cargo", "Cargo", 500),
  };
}

export async function createEbdl(actor: Actor, form: FormData) {
  const data = readEbdl(form);
  const externalId = text(form, "reference", "Bill of lading number", 40).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._-]*$/.test(externalId)) {
    throw new WorkflowError("The bill of lading number can only contain letters, digits, dots, dashes and underscores.");
  }
  const fileIds = list(form, "fileIds");
  return change(actor, "manageBillsOfLading", async (tx) => {
    if (await tx.ebdlRecord.findFirst({ where: { externalId, organizationId: actor.operatorOrganizationId } })) {
      throw new WorkflowError(`Bill of lading ${externalId} already exists.`);
    }
    const record = await tx.ebdlRecord.create({
      data: { ...data, externalId, status: EbdlStatus.AWAITING_RELEASE, organizationId: actor.operatorOrganizationId },
    });
    const files = await attachFiles(tx, actor, fileIds, { ebdlRecordId: record.id });
    await audit(tx, actor, { action: "ebdl.created", entityType: "ebdl", entityId: externalId, summary: `Added bill of lading ${externalId}`, details: { ...diff({}, data), files } });
    return externalId;
  });
}

export async function updateEbdl(actor: Actor, externalId: string, form: FormData) {
  const data = readEbdl(form);
  const fileIds = list(form, "fileIds");
  return change(actor, "manageBillsOfLading", async (tx) => {
    const { id } = await findEbdl(tx, actor, externalId);
    await assertEbdlEditable(tx, id);
    const record = await tx.ebdlRecord.findUniqueOrThrow({ where: { id } });
    const changes = diff(record, data);
    const files = await attachFiles(tx, actor, fileIds, { ebdlRecordId: id });
    if (Object.keys(changes).length > 0 || files.length > 0) {
      await tx.ebdlRecord.update({ where: { id }, data: { ...data, status: "AWAITING_RELEASE" } });
      await audit(tx, actor, {
        action: "ebdl.updated",
        entityType: "ebdl",
        entityId: externalId,
        summary: `Updated bill of lading ${externalId}`,
        details: { ...changes, files },
      });
    }
    return externalId;
  });
}
