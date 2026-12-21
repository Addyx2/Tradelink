import {
  CountryRiskLevel,
  DdsStatus,
  EudrActivityType,
  EudrCommodity,
  EudrOperatorRole,
  EvidenceCategory,
  Prisma,
  RiskConclusion,
} from "@prisma/client";
import type { AppSessionUser as Actor } from "@/lib/auth";
import { assertBatchesEditable, batchesChanged, loadChecklist, lockBatches, refreshProgress, refreshSupplier } from "@/lib/workflow/batch-state";
import { isComplete, needsPolygon } from "@/lib/workflow/checklist";
import { audit, change, diff, nextExternalId, type Tx } from "@/lib/workflow/context";
import { WorkflowError } from "@/lib/workflow/errors";
import { attachFiles } from "@/lib/workflow/files";
import { findBatch, findPlot, findSupplier } from "@/lib/workflow/find";
import { parsePlotGeometry } from "@/lib/workflow/geojson";
import { choice, countryCode, list, optionalBoolean, optionalDate, optionalNumber, optionalText, text } from "@/lib/workflow/input";

const words = (value: string) => value.toLowerCase().replaceAll("_", " ");

async function batchRefs(tx: Tx, batchIds: string[]) {
  const batches = await tx.batch.findMany({ where: { id: { in: batchIds } }, select: { externalId: true } });
  return batches.map((batch) => batch.externalId);
}

// --- Plots -----------------------------------------------------------------

export async function createPlot(actor: Actor, batchRef: string, form: FormData) {
  const geometry = parsePlotGeometry(text(form, "geojson", "Plot location", 200_000));
  const data = {
    name: optionalText(form, "name", "Plot name", 200),
    countryCode: countryCode(form, "countryCode", "Country"),
    region: optionalText(form, "region", "Region", 200),
    areaHectares: optionalNumber(form, "areaHectares", "Area"),
  };
  return change(actor, "addPlots", async (tx) => {
    const batch = await findBatch(tx, actor, batchRef);
    if (!batch.eudrCommodity) {
      throw new WorkflowError(`${batchRef} is outside EUDR scope, so it does not need plots.`);
    }
    if (!data.areaHectares) {
      throw new WorkflowError("Area is required.");
    }
    if (geometry.type === "Point" && needsPolygon({ commodity: batch.eudrCommodity, areaHectares: data.areaHectares })) {
      throw new WorkflowError("Plots over 4 hectares need a polygon, not a single point.");
    }
    await assertBatchesEditable(tx, [batch.id]);
    const externalId = await nextExternalId(tx, actor.operatorOrganizationId, "PLT", data.countryCode);
    await tx.productionPlot.create({
      data: {
        ...data,
        externalId,
        geometryType: geometry.type === "Point" ? "POINT" : "POLYGON",
        geojson: geometry,
        commodity: batch.eudrCommodity,
        supplierId: batch.supplierId,
        organizationId: actor.operatorOrganizationId,
        batches: { create: { batchId: batch.id } },
      },
    });
    await audit(tx, actor, { action: "plot.created", entityType: "plot", entityId: externalId, related: [batchRef], summary: `Added plot ${externalId} to ${batchRef}`, details: { ...data, batch: batchRef, geometry } });
    await batchesChanged(tx, actor, [batch.id], `plot ${externalId} was added`);
    return externalId;
  });
}

export async function linkPlot(actor: Actor, batchRef: string, form: FormData) {
  const plotRef = text(form, "plotId", "Plot");
  return change(actor, "addPlots", async (tx) => {
    const batch = await findBatch(tx, actor, batchRef);
    const plot = await findPlot(tx, actor, plotRef);
    if (plot.supplierId !== batch.supplierId) {
      throw new WorkflowError(`${plotRef} belongs to a different supplier.`);
    }
    if (plot.batches.some((link) => link.batchId === batch.id)) {
      throw new WorkflowError(`${plotRef} is already linked to ${batchRef}.`);
    }
    await assertBatchesEditable(tx, [batch.id]);
    await tx.batchPlot.create({ data: { batchId: batch.id, plotId: plot.id } });
    await audit(tx, actor, { action: "plot.linked", entityType: "plot", entityId: plotRef, related: [batchRef], summary: `Linked plot ${plotRef} to ${batchRef}`, details: { batch: batchRef } });
    await batchesChanged(tx, actor, [batch.id], `plot ${plotRef} was linked`);
  });
}

export async function unlinkPlot(actor: Actor, batchRef: string, plotRef: string) {
  return change(actor, "addPlots", async (tx) => {
    const batch = await findBatch(tx, actor, batchRef);
    const plot = await findPlot(tx, actor, plotRef);
    await assertBatchesEditable(tx, [batch.id]);
    const { count } = await tx.batchPlot.deleteMany({ where: { batchId: batch.id, plotId: plot.id } });
    if (count > 0) {
      await audit(tx, actor, { action: "plot.unlinked", entityType: "plot", entityId: plotRef, related: [batchRef], summary: `Removed plot ${plotRef} from ${batchRef}`, details: { batch: batchRef } });
      await batchesChanged(tx, actor, [batch.id], `plot ${plotRef} was removed`);
    }
  });
}

export async function checkPlot(actor: Actor, plotRef: string, form: FormData) {
  const data = {
    deforestationFree: optionalBoolean(form, "deforestationFree"),
    legalityVerified: optionalBoolean(form, "legalityVerified"),
    deforestationSource: optionalText(form, "deforestationSource", "Source of the check", 300),
  };
  if (data.deforestationFree !== null && !data.deforestationSource) {
    throw new WorkflowError("Say what the deforestation check was based on, such as the satellite report used.");
  }
  return change(actor, "checkPlots", async (tx) => {
    const plot = await findPlot(tx, actor, plotRef);
    const batchIds = plot.batches.map((link) => link.batchId);
    const changes = diff(plot, data);
    if (Object.keys(changes).length === 0) {
      return;
    }
    await assertBatchesEditable(tx, batchIds);
    await tx.productionPlot.update({
      where: { id: plot.id },
      data: { ...data, deforestationCheckedAt: data.deforestationFree === null ? null : new Date() },
    });
    await audit(tx, actor, { action: "plot.checked", entityType: "plot", entityId: plotRef, related: await batchRefs(tx, batchIds), summary: `Recorded checks on plot ${plotRef}`, details: changes });
    await batchesChanged(tx, actor, batchIds, `the checks on plot ${plotRef} changed`);
  });
}

// --- Evidence --------------------------------------------------------------

/** Batches whose checklist depends on a piece of evidence. */
async function batchesUsing(tx: Tx, evidence: { batchId: string | null; plotId: string | null; supplierId: string | null }) {
  if (evidence.batchId || evidence.plotId) {
    const links = evidence.plotId ? await tx.batchPlot.findMany({ where: { plotId: evidence.plotId } }) : [];
    return [...new Set([...(evidence.batchId ? [evidence.batchId] : []), ...links.map((link) => link.batchId)])];
  }
  const batches = evidence.supplierId ? await tx.batch.findMany({ where: { supplierId: evidence.supplierId }, select: { id: true } }) : [];
  return batches.map((batch) => batch.id);
}

export async function addEvidence(actor: Actor, form: FormData) {
  const data = {
    title: text(form, "title", "Title", 200),
    category: choice(form, "category", "Category", EvidenceCategory),
    issuedBy: optionalText(form, "issuedBy", "Issued by", 200),
    issuedAt: optionalDate(form, "issuedAt", "Issue date"),
    expiresAt: optionalDate(form, "expiresAt", "Expiry date"),
  };
  const [kind, ref] = text(form, "target", "What this supports").split(":");
  const fileIds = list(form, "fileIds");
  if (fileIds.length === 0) {
    throw new WorkflowError("Attach at least one file.");
  }
  return change(actor, "uploadEvidence", async (tx) => {
    const target = { batchId: null as string | null, plotId: null as string | null, supplierId: null as string | null };
    if (kind === "batch") {
      const batch = await findBatch(tx, actor, ref);
      target.batchId = batch.id;
      target.supplierId = batch.supplierId;
    } else if (kind === "plot") {
      const plot = await findPlot(tx, actor, ref);
      target.plotId = plot.id;
      target.supplierId = plot.supplierId;
    } else if (kind === "supplier") {
      target.supplierId = (await findSupplier(tx, actor, ref)).id;
    } else {
      throw new WorkflowError("Choose the batch, plot or supplier this supports.");
    }

    const batchIds = await batchesUsing(tx, target);
    const supplierLevel = !target.batchId && !target.plotId;
    if (!supplierLevel) {
      await assertBatchesEditable(tx, batchIds);
    }
    const externalId = await nextExternalId(tx, actor.operatorOrganizationId, "EV");
    const evidence = await tx.complianceEvidence.create({
      data: { ...data, ...target, externalId, submittedBy: actor.name, organizationId: actor.operatorOrganizationId },
    });
    const files = await attachFiles(tx, actor, fileIds, { evidenceId: evidence.id });
    await audit(tx, actor, {
      action: "evidence.submitted",
      entityType: "evidence",
      entityId: externalId,
      related: [ref, ...(await batchRefs(tx, batchIds))],
      summary: `Submitted ${words(data.category)} evidence ${externalId} for ${ref}`,
      details: { ...diff({}, data), target: ref, files },
    });
    if (supplierLevel) {
      await refreshProgress(tx, batchIds);
    } else {
      await batchesChanged(tx, actor, batchIds, `new evidence ${externalId} needs review`);
    }
    return externalId;
  });
}

export async function reviewEvidence(actor: Actor, evidenceRef: string, form: FormData) {
  const verdict = choice(form, "verdict", "Decision", { verified: "VERIFIED", rejected: "REJECTED" } as const);
  const note = optionalText(form, "note", "Note", 1000);
  if (verdict === "REJECTED" && !note) {
    throw new WorkflowError("Say why the evidence is rejected, so the supplier knows what to fix.");
  }
  return change(actor, "reviewEvidence", async (tx) => {
    const evidence = await tx.complianceEvidence.findFirst({
      where: { externalId: evidenceRef, organizationId: actor.operatorOrganizationId },
      include: { _count: { select: { files: { where: { status: "STORED" } } } } },
    });
    if (!evidence) {
      throw new WorkflowError(`Evidence ${evidenceRef} was not found.`);
    }
    const batchIds = await batchesUsing(tx, evidence);
    // Locking first means two reviewers cannot both act on the same pending item.
    await lockBatches(tx, batchIds);
    const { status } = await tx.complianceEvidence.findUniqueOrThrow({ where: { id: evidence.id } });
    if (status === "REJECTED" || status === verdict) {
      throw new WorkflowError(`${evidenceRef} has already been ${words(status)}. Upload a new version instead.`);
    }
    if (verdict === "VERIFIED" && evidence._count.files === 0) {
      throw new WorkflowError(`${evidenceRef} has no file attached, so there is nothing to verify.`);
    }
    if (verdict === "VERIFIED" && evidence.expiresAt && evidence.expiresAt <= new Date()) {
      throw new WorkflowError(`${evidenceRef} has expired.`);
    }
    // Overturning verified evidence can undermine an approval. Reviewing a pending item cannot.
    const overturned = status === "VERIFIED";
    if (overturned) {
      await assertBatchesEditable(tx, batchIds);
    }
    await tx.complianceEvidence.update({
      where: { id: evidence.id },
      data: { status: verdict, verifiedBy: actor.name, verifiedAt: new Date(), reviewNote: note },
    });
    await audit(tx, actor, {
      action: `evidence.${words(verdict)}`,
      entityType: "evidence",
      entityId: evidenceRef,
      related: await batchRefs(tx, batchIds),
      summary: `${verdict === "VERIFIED" ? "Verified" : "Rejected"} evidence ${evidenceRef}`,
      details: { from: status, note },
    });
    if (overturned) {
      await batchesChanged(tx, actor, batchIds, `evidence ${evidenceRef} was rejected`);
    } else {
      await refreshProgress(tx, batchIds);
    }
  });
}

// --- Risk assessment and mitigation ----------------------------------------

export const RISK_CRITERIA = {
  countryAndRegion: "Country and region risk",
  deforestationPrevalence: "Deforestation or forest degradation nearby",
  supplyChainComplexity: "Supply chain complexity and mixing risk",
  legality: "Legality, land rights and indigenous peoples",
  informationReliability: "Reliability of the information provided",
} as const;

export async function assessRisk(actor: Actor, batchRef: string, form: FormData) {
  const countryRisk = choice(form, "countryRisk", "Country risk", CountryRiskLevel);
  const conclusion = choice(form, "conclusion", "Conclusion", RiskConclusion);
  const notes = optionalText(form, "notes", "Notes");
  const criteria = Object.fromEntries(Object.entries(RISK_CRITERIA).map(([key, label]) => [key, text(form, key, label)]));
  return change(actor, "assessRisk", async (tx) => {
    const batch = await findBatch(tx, actor, batchRef);
    if (!batch.eudrCommodity) {
      throw new WorkflowError(`${batchRef} is outside EUDR scope, so it does not need a risk assessment.`);
    }
    await assertBatchesEditable(tx, [batch.id]);
    const previous = await tx.eudrRiskAssessment.findFirst({
      where: { batchId: batch.id },
      orderBy: { createdAt: "desc" },
      include: { mitigations: { orderBy: { createdAt: "asc" } } },
    });
    const externalId = await nextExternalId(tx, actor.operatorOrganizationId, "RA");
    await tx.eudrRiskAssessment.create({
      data: {
        externalId,
        batchId: batch.id,
        countryRisk,
        conclusion,
        criteria,
        notes,
        assessedBy: actor.name,
        assessedAt: new Date(),
        organizationId: actor.operatorOrganizationId,
        // Carry measures forward so a new assessment cannot drop one that is still open.
        mitigations: {
          create: previous?.mitigations.map(({ description, status, owner, dueDate, completedAt, outcome }) => ({ description, status, owner, dueDate, completedAt, outcome })) ?? [],
        },
      },
    });
    await audit(tx, actor, {
      action: "risk.assessed",
      entityType: "risk_assessment",
      entityId: externalId, related: [batchRef],
      summary: `Assessed ${batchRef} as ${words(conclusion)} risk`,
      details: { batch: batchRef, countryRisk, conclusion, criteria, notes, replaces: previous?.externalId ?? null },
    });
    await batchesChanged(tx, actor, [batch.id], `risk was reassessed in ${externalId}`);
    return externalId;
  });
}

async function latestAssessment(tx: Tx, batchId: string) {
  const assessment = await tx.eudrRiskAssessment.findFirst({ where: { batchId }, orderBy: { createdAt: "desc" } });
  if (!assessment) {
    throw new WorkflowError("Record a risk assessment first.");
  }
  return assessment;
}

export async function addMitigation(actor: Actor, batchRef: string, form: FormData) {
  const data = {
    description: text(form, "description", "Measure", 1000),
    owner: optionalText(form, "owner", "Owner", 200),
    dueDate: optionalDate(form, "dueDate", "Due date"),
  };
  return change(actor, "assessRisk", async (tx) => {
    const batch = await findBatch(tx, actor, batchRef);
    await assertBatchesEditable(tx, [batch.id]);
    const assessment = await latestAssessment(tx, batch.id);
    await tx.riskMitigationMeasure.create({ data: { ...data, riskAssessmentId: assessment.id } });
    await audit(tx, actor, { action: "mitigation.added", entityType: "risk_assessment", entityId: assessment.externalId, related: [batchRef], summary: `Added a mitigation measure for ${batchRef}`, details: diff({}, data) });
    await batchesChanged(tx, actor, [batch.id], "a mitigation measure was added");
  });
}

export async function closeMitigation(actor: Actor, batchRef: string, measureId: string, form: FormData) {
  const outcome = text(form, "outcome", "Outcome", 1000);
  return change(actor, "assessRisk", async (tx) => {
    const batch = await findBatch(tx, actor, batchRef);
    await assertBatchesEditable(tx, [batch.id]);
    const assessment = await latestAssessment(tx, batch.id);
    const measure = await tx.riskMitigationMeasure.findFirst({
      where: { id: measureId, riskAssessmentId: assessment.id, status: { in: ["OPEN", "IN_PROGRESS"] } },
    });
    if (!measure) {
      throw new WorkflowError("That measure was not found or is already closed.");
    }
    await tx.riskMitigationMeasure.update({ where: { id: measure.id }, data: { status: "COMPLETED", outcome, completedAt: new Date() } });
    await audit(tx, actor, {
      action: "mitigation.completed",
      entityType: "risk_assessment",
      entityId: assessment.externalId, related: [batchRef],
      summary: `Completed a mitigation measure for ${batchRef}`,
      details: { description: measure.description, outcome },
    });
    await batchesChanged(tx, actor, [batch.id], "a mitigation measure was completed");
  });
}

// --- Due diligence statements ----------------------------------------------

export async function createStatement(actor: Actor, batchRef: string, form: FormData) {
  const data = {
    operatorRole: choice(form, "operatorRole", "Your role", EudrOperatorRole),
    activityType: choice(form, "activityType", "Activity", EudrActivityType),
    productDescription: text(form, "productDescription", "Product description", 500),
    countryOfProduction: countryCode(form, "countryOfProduction", "Country of production"),
    netMassKg: optionalNumber(form, "netMassKg", "Net mass"),
    upstreamReferences: (optionalText(form, "upstreamReferences", "Upstream reference numbers") ?? "").split(/[\s,;]+/).filter(Boolean),
  };
  return change(actor, "manageStatements", async (tx) => {
    const batch = await findBatch(tx, actor, batchRef);
    if (!batch.eudrCommodity || !batch.hsCode) {
      throw new WorkflowError(`Set the EUDR commodity and HS code on ${batchRef} first.`);
    }
    await assertBatchesEditable(tx, [batch.id]);
    const assessment = await tx.eudrRiskAssessment.findFirst({ where: { batchId: batch.id }, orderBy: { createdAt: "desc" } });
    const externalId = await nextExternalId(tx, actor.operatorOrganizationId, "DDS");
    await tx.dueDiligenceStatement.create({
      data: {
        ...data,
        externalId,
        netMassKg: data.netMassKg ?? batch.netMassKg,
        commodity: batch.eudrCommodity,
        hsCode: batch.hsCode,
        riskAssessmentId: assessment?.id ?? null,
        organizationId: actor.operatorOrganizationId,
        batches: { create: { batchId: batch.id } },
      },
    });
    await audit(tx, actor, { action: "statement.created", entityType: "statement", entityId: externalId, related: [batchRef], summary: `Drafted statement ${externalId} for ${batchRef}`, details: { ...data, batch: batchRef } });
    await batchesChanged(tx, actor, [batch.id], `statement ${externalId} was added`);
    return externalId;
  });
}

/** Records what happened to a statement in the EU Information System. Filing itself is done there. */
export async function updateStatement(actor: Actor, statementRef: string, form: FormData) {
  const data = {
    status: choice(form, "status", "Status", DdsStatus),
    referenceNumber: optionalText(form, "referenceNumber", "Reference number", 60),
    verificationNumber: optionalText(form, "verificationNumber", "Verification number", 60),
  };
  if (data.status === "AVAILABLE" && !data.referenceNumber) {
    throw new WorkflowError("Enter the reference number the EU Information System gave you.");
  }
  return change(actor, "manageStatements", async (tx) => {
    const statement = await tx.dueDiligenceStatement.findFirst({
      where: { externalId: statementRef, organizationId: actor.operatorOrganizationId },
      include: { batches: true },
    });
    if (!statement) {
      throw new WorkflowError(`Statement ${statementRef} was not found.`);
    }
    const changes = diff(statement, data);
    if (Object.keys(changes).length === 0) {
      return;
    }
    const batchIds = statement.batches.map((row) => row.batchId);
    await assertBatchesEditable(tx, batchIds);
    const filed = data.status === "SUBMITTED" || data.status === "AVAILABLE";
    await tx.dueDiligenceStatement.update({
      where: { id: statement.id },
      data: { ...data, ...(filed && !statement.submittedAt ? { submittedAt: new Date(), submittedBy: actor.name } : {}) },
    });
    await audit(tx, actor, { action: "statement.updated", entityType: "statement", entityId: statementRef, related: await batchRefs(tx, batchIds), summary: `Set statement ${statementRef} to ${words(data.status)}`, details: changes });
    await batchesChanged(tx, actor, batchIds, `statement ${statementRef} changed`);
  });
}

// --- Compliance decision ---------------------------------------------------

export async function decideBatch(actor: Actor, batchRef: string, form: FormData) {
  const decision = choice(form, "decision", "Decision", { approve: "APPROVED", reject: "REJECTED" } as const);
  const note = optionalText(form, "note", "Note", 1000);
  if (decision === "REJECTED" && !note) {
    throw new WorkflowError("Say why the batch is blocked.");
  }
  return change(actor, "approveBatch", async (tx) => {
    const { id } = await findBatch(tx, actor, batchRef);
    await assertBatchesEditable(tx, [id]);
    const batch = await tx.batch.findUniqueOrThrow({ where: { id }, include: { approvals: { orderBy: { createdAt: "desc" }, take: 1 } } });
    if (batch.complianceStatus === "READY" && batch.approvals[0]?.decision === "APPROVED" && decision === "APPROVED") {
      throw new WorkflowError(`${batchRef} is already approved.`);
    }
    const checklist = await loadChecklist(tx, id);
    if (decision === "APPROVED" && !isComplete(checklist)) {
      const failing = checklist.filter((item) => !item.passed).map((item) => item.label.toLowerCase());
      throw new WorkflowError(`${batchRef} cannot be approved yet. Still open: ${failing.join(", ")}.`);
    }
    await tx.batch.update({ where: { id }, data: { complianceStatus: decision === "APPROVED" ? "READY" : "BLOCKED" } });
    await tx.batchApproval.create({
      data: {
        batchId: id,
        decision,
        note,
        checklist: checklist as unknown as Prisma.InputJsonValue,
        decidedBy: actor.name,
        decidedById: actor.id,
        organizationId: actor.operatorOrganizationId,
      },
    });
    await audit(tx, actor, {
      action: decision === "APPROVED" ? "batch.approved" : "batch.blocked",
      entityType: "batch",
      entityId: batchRef,
      summary: `${decision === "APPROVED" ? "Approved" : "Blocked"} ${batchRef}${note ? `: ${note}` : ""}`,
      details: { note, checklist: checklist.map(({ id: item, passed }) => ({ item, passed })) },
    });
    await refreshSupplier(tx, batch.supplierId);
  });
}
