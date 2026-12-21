// Runs the real workflow against Postgres. Needs a migrated local database:
// DATABASE_URL=... RUN_DB_TESTS=1 npx vitest run lib/workflow/workflow.db.test.ts
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { AppSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { UserRole } from "@/lib/types";
import * as eudr from "@/lib/workflow/eudr";
import { findReadableFile } from "@/lib/workflow/file-access";
import { finishUpload, readChunks, startUpload, storeChunk } from "@/lib/workflow/files";
import * as records from "@/lib/workflow/records";
import { CHUNK_BYTES } from "@/lib/workflow/upload-limits";

// lib/auth only supplies a type here, but importing it would start the sign-in library.
const form = (values: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    [value].flat().forEach((item) => data.append(key, item));
  }
  return data;
};

async function upload(actor: AppSessionUser, fileName: string, content: Buffer) {
  const { id, chunks } = await startUpload(actor, { fileName, sizeBytes: content.length });
  for (let index = 0; index < chunks; index += 1) {
    await storeChunk(actor, id, index, content.subarray(index * CHUNK_BYTES, (index + 1) * CHUNK_BYTES));
  }
  await finishUpload(actor, id);
  return id;
}

const pdf = (size = 200) => Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(size, 7)]);

describe.skipIf(!process.env.RUN_DB_TESTS)("a trade from supplier to release", () => {
  const people = {} as Record<"master" | "compliance" | "inspection" | "supplier" | "otherSupplier" | "client" | "otherClient" | "outsider", AppSessionUser>;
  let batch: string;
  let shipment: string;
  let bill: string;
  let evidence: string[];
  let evidenceFile: string;
  let billFile: string;

  const status = async () => (await prisma.batch.findFirstOrThrow({ where: { externalId: batch, organizationId: people.master.organizationId } })).complianceStatus;
  const auditCount = () => prisma.auditLog.count({ where: { organizationId: people.master.organizationId } });

  beforeAll(async () => {
    const organization = (name: string, managedById?: string) => prisma.organization.create({ data: { name, slug: `${name}-${randomUUID()}`, managedById } });
    const person = (role: UserRole, own: { id: string; name: string }, operator = own, supplierId: string | null = null): AppSessionUser => ({
      id: randomUUID(), name: `${role} person`, email: `${role}@example.test`, role, organizationId: own.id, organizationName: own.name, operatorOrganizationId: operator.id, supplierId,
    });
    const giants = await organization("trader");
    people.master = person("trademaster", giants);
    people.compliance = person("trade_officer_compliance", giants);
    people.inspection = person("trade_officer_inspection", giants);
    people.outsider = person("trademaster", await organization("rival"));
    for (const key of ["supplier", "otherSupplier"] as const) {
      const account = await organization(key, giants.id);
      const ref = await records.createSupplier(people.master, form({ name: key, country: "Ghana" }));
      const record = await prisma.supplier.update({ where: { organizationId_externalId: { organizationId: giants.id, externalId: ref } }, data: { accountOrganizationId: account.id } });
      people[key] = person("supplier", account, giants, record.id);
    }
    for (const key of ["client", "otherClient"] as const) {
      const account = await organization(key, giants.id);
      await prisma.user.create({ data: { name: key, email: `${randomUUID()}@example.test`, role: "CLIENT", organizationId: account.id } });
      people[key] = person("client", account, giants);
    }
  });

  it("creates the batch, bill of lading and shipment", async () => {
    batch = await records.createBatch(people.master, form({
      supplierId: "SUP-0001", commodity: "Cocoa beans", volume: "18.4 MT", originCountry: "Ghana", forestRisk: "LOW",
      eudrCommodity: "COCOA", hsCode: "1801", netMassKg: "18400", harvestStartDate: "2026-09-01", harvestEndDate: "2026-11-30",
    }));
    billFile = await upload(people.master, "bill.pdf", pdf());
    const details = { version: "v1", issueDate: "2026-12-01", shipper: "A", consignee: "B", carrier: "C", cargo: "Cocoa" };
    bill = await records.createEbdl(people.master, form({ ...details, reference: "MSCU-1", fileIds: billFile }));
    shipment = await records.createShipment(people.master, form({
      origin: "Tema", destination: "Hamburg", carrier: "MSC", vehicle: "MV Test", eta: "2027-01-10T08:00", batchIds: batch, ebdlId: bill, clientOrganizationId: people.client.organizationId,
    }));
    expect([batch, shipment]).toEqual(["BAT-0001", "SHP-0001"]);
  });

  it("gives simultaneous records different references", async () => {
    const refs = await Promise.all([1, 2, 3, 4].map((n) => records.createSupplier(people.master, form({ name: `Bulk ${n}`, country: "Togo" }))));
    expect(new Set(refs).size).toBe(4);
  });

  it("refuses to approve or release before the work is done", async () => {
    await expect(eudr.decideBatch(people.compliance, batch, form({ decision: "APPROVED" }))).rejects.toThrow("cannot be approved yet");
    await expect(records.releaseShipment(people.master, shipment)).rejects.toThrow("has not been approved");
  });

  it("lets the supplier add its own plots and evidence, and nobody else's", async () => {
    const plot = form({ countryCode: "GH", areaHectares: "3", geojson: '{"type":"Point","coordinates":[-2.301118,5.795402]}' });
    await expect(eudr.createPlot(people.otherSupplier, batch, plot)).rejects.toThrow("not found");
    await expect(eudr.createPlot(people.outsider, batch, plot)).rejects.toThrow("not found");
    await expect(eudr.createPlot(people.client, batch, plot)).rejects.toThrow();
    await expect(eudr.createPlot(people.supplier, batch, form({ countryCode: "GH", areaHectares: "9", geojson: '{"type":"Point","coordinates":[1,1]}' }))).rejects.toThrow("polygon");
    const plotRef = await eudr.createPlot(people.supplier, batch, plot);
    expect(plotRef).toBe("PLT-GH-0001");

    evidenceFile = await upload(people.supplier, "report.pdf", pdf(CHUNK_BYTES * 2));
    const add = (category: string, target: string, fileId: string) => eudr.addEvidence(people.supplier, form({ title: category, category, target, fileIds: fileId }));
    await expect(eudr.addEvidence(people.otherSupplier, form({ title: "x", category: "OTHER", target: `batch:${batch}`, fileIds: evidenceFile }))).rejects.toThrow("not found");
    evidence = [
      await add("GEOLOCATION", `plot:${plotRef}`, evidenceFile),
      await add("DEFORESTATION_FREE", `batch:${batch}`, await upload(people.supplier, "a.pdf", pdf())),
      await add("LEGALITY", "supplier:SUP-0001", await upload(people.supplier, "b.pdf", pdf())),
    ];
    // A file already attached to a record cannot be used again.
    await expect(add("OTHER", `batch:${batch}`, evidenceFile)).rejects.toThrow("did not finish uploading");
    await expect(eudr.reviewEvidence(people.supplier, evidence[0], form({ verdict: "VERIFIED" }))).rejects.toThrow("role does not allow");
    await expect(eudr.checkPlot(people.supplier, plotRef, form({ legalityVerified: "yes" }))).rejects.toThrow("role does not allow");

    for (const ref of evidence) {
      await eudr.reviewEvidence(people.compliance, ref, form({ verdict: "VERIFIED" }));
    }
    await eudr.checkPlot(people.compliance, plotRef, form({ deforestationFree: "yes", legalityVerified: "yes", deforestationSource: "Report" }));
  });

  it("stores files byte for byte and shows them only to the right people", async () => {
    const parts: Uint8Array[] = [];
    for await (const chunk of readChunks(evidenceFile)) {
      parts.push(chunk);
    }
    expect(Buffer.concat(parts).equals(pdf(CHUNK_BYTES * 2))).toBe(true);
    const canRead = async (key: keyof typeof people, file: string) => (await findReadableFile(people[key], file)) !== null;
    expect(await Promise.all((["compliance", "inspection", "supplier", "otherSupplier", "client", "outsider"] as const).map((key) => canRead(key, evidenceFile)))).toEqual([true, true, true, false, false, false]);
    expect(await Promise.all((["master", "supplier", "client", "outsider"] as const).map((key) => canRead(key, billFile)))).toEqual([true, false, false, false]);
  });

  it("rejects files that are not what their name says", async () => {
    await expect(upload(people.supplier, "fake.pdf", Buffer.from("<html></html>"))).rejects.toThrow("does not look like a real PDF");
    await expect(startUpload(people.supplier, { fileName: "run.exe", sizeBytes: 10 })).rejects.toThrow("not accepted");
    await expect(startUpload(people.client, { fileName: "a.pdf", sizeBytes: 10 })).rejects.toThrow("role does not allow");
    const { id } = await startUpload(people.supplier, { fileName: "a.pdf", sizeBytes: 10 });
    await expect(storeChunk(people.compliance, id, 0, new Uint8Array(10))).rejects.toThrow("not found");
    await expect(finishUpload(people.supplier, id)).rejects.toThrow("missing");
  });

  it("approves once risk and the statement are recorded", async () => {
    const findings = Object.fromEntries(Object.keys(eudr.RISK_CRITERIA).map((key) => [key, "Fine"]));
    await eudr.assessRisk(people.compliance, batch, form({ ...findings, countryRisk: "STANDARD", conclusion: "NEGLIGIBLE" }));
    const dds = await eudr.createStatement(people.compliance, batch, form({ operatorRole: "OPERATOR", activityType: "IMPORT", productDescription: "Cocoa", countryOfProduction: "GH" }));
    await expect(eudr.decideBatch(people.compliance, batch, form({ decision: "APPROVED" }))).rejects.toThrow("due diligence statement");
    await eudr.updateStatement(people.compliance, dds, form({ status: "AVAILABLE", referenceNumber: "26GH1", verificationNumber: "V1" }));
    await expect(eudr.decideBatch(people.master, batch, form({ decision: "APPROVED" }))).rejects.toThrow("role does not allow");
    await eudr.decideBatch(people.compliance, batch, form({ decision: "APPROVED" }));
    expect(await status()).toBe("READY");
  });

  it("sends an approved batch back to review when its facts change", async () => {
    const edit = (mass: string) => records.updateBatch(people.master, batch, form({
      supplierId: "SUP-0001", commodity: "Cocoa beans", volume: "18.4 MT", originCountry: "Ghana", forestRisk: "LOW",
      eudrCommodity: "COCOA", hsCode: "1801", netMassKg: mass, harvestStartDate: "2026-09-01", harvestEndDate: "2026-11-30",
    }));
    await edit("18400");
    expect(await status()).toBe("READY");
    await edit("20000");
    expect(await status()).toBe("REVIEW");
    await expect(records.releaseShipment(people.master, shipment)).rejects.toThrow("has not been approved");
    await edit("18400");
    await eudr.decideBatch(people.compliance, batch, form({ decision: "APPROVED" }));
  });

  it("does not release on evidence that expired after approval", async () => {
    const where = { organizationId_externalId: { organizationId: people.master.organizationId, externalId: evidence[2] } };
    await prisma.complianceEvidence.update({ where, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(records.releaseShipment(people.master, shipment)).rejects.toThrow("no longer passes");
    await prisma.complianceEvidence.update({ where, data: { expiresAt: null } });
  });

  it("releases once, shows the client the bill and locks the batch", async () => {
    await expect(records.releaseShipment(people.compliance, shipment)).rejects.toThrow("role does not allow");
    const results = await Promise.allSettled([records.releaseShipment(people.master, shipment), records.releaseShipment(people.master, shipment)]);
    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await findReadableFile(people.client, billFile)).not.toBeNull();
    expect(await findReadableFile(people.otherClient, billFile)).toBeNull();
    await expect(eudr.reviewEvidence(people.compliance, evidence[0], form({ verdict: "REJECTED", note: "Wrong" }))).rejects.toThrow("Withdraw that release");
    await expect(records.updateEbdl(people.master, bill, form({ version: "v2", issueDate: "2026-12-01", shipper: "A", consignee: "B", carrier: "C", cargo: "D" }))).rejects.toThrow("Withdraw that release");
  });

  it("hides the bill again and allows changes when the release is withdrawn", async () => {
    await records.withdrawRelease(people.master, shipment, form({ reason: "Wrong consignee" }));
    expect(await findReadableFile(people.client, billFile)).toBeNull();
    await eudr.reviewEvidence(people.compliance, evidence[0], form({ verdict: "REJECTED", note: "Wrong plot" }));
    expect(await status()).toBe("REVIEW");
  });

  it("logs changes with their author, logs nothing for refused ones, and cannot be edited", async () => {
    const before = await auditCount();
    await expect(records.createSupplier(people.supplier, form({ name: "x", country: "y" }))).rejects.toThrow();
    await expect(records.createEbdl(people.master, form({ reference: "MSCU-2", version: "v1", issueDate: "2026-12-01", shipper: "A", consignee: "B", carrier: "C", cargo: "D", fileIds: "missing" }))).rejects.toThrow();
    expect(await auditCount()).toBe(before);
    expect(await prisma.ebdlRecord.findFirst({ where: { externalId: "MSCU-2", organizationId: people.master.organizationId } })).toBeNull();

    const release = await prisma.auditLog.findFirstOrThrow({ where: { action: "shipment.released", organizationId: people.master.organizationId } });
    expect(release.relatedIds).toEqual([shipment, batch, bill]);
    expect(release).toMatchObject({ actorId: people.master.id, actorRole: "trademaster", entityId: shipment });
    await expect(prisma.auditLog.update({ where: { id: release.id }, data: { actorName: "Someone else" } })).rejects.toThrow("cannot be changed");
    await expect(prisma.auditLog.delete({ where: { id: release.id } })).rejects.toThrow("cannot be changed");
  });
});
