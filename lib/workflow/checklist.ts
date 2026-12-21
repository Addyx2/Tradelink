import type {
  CountryRiskLevel,
  DdsStatus,
  EudrCommodity,
  EudrOperatorRole,
  EvidenceCategory,
  EvidenceStatus,
  MitigationStatus,
  PlotGeometryType,
  RiskConclusion,
} from "@prisma/client";

export interface ChecklistItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface BatchFacts {
  eudrCommodity: EudrCommodity | null;
  hsCode: string | null;
  netMassKg: number | null;
  harvestStartDate: Date | null;
  harvestEndDate: Date | null;
  plots: Array<{
    externalId: string;
    commodity: EudrCommodity;
    geometryType: PlotGeometryType;
    areaHectares: number | null;
    deforestationFree: boolean | null;
    legalityVerified: boolean | null;
  }>;
  /** Evidence on the batch itself, on its plots, or on its supplier. */
  evidence: Array<{
    externalId: string;
    category: EvidenceCategory;
    status: EvidenceStatus;
    expiresAt: Date | null;
    hasFile: boolean;
    supplierLevel: boolean;
  }>;
  /** Most recent assessment, if any. */
  assessment: {
    externalId: string;
    countryRisk: CountryRiskLevel;
    conclusion: RiskConclusion;
    mitigations: Array<{ status: MitigationStatus }>;
  } | null;
  statements: Array<{
    externalId: string;
    status: DdsStatus;
    operatorRole: EudrOperatorRole;
    commodity: EudrCommodity;
    referenceNumber: string | null;
    verificationNumber: string | null;
    upstreamReferences: string[];
    netMassKg: number | null;
    /** Combined net mass of every batch the statement covers. */
    coveredMassKg: number;
  }>;
}

const REQUIRED_EVIDENCE: Array<{ category: EvidenceCategory; label: string }> = [
  { category: "GEOLOCATION", label: "Geolocation evidence verified" },
  { category: "DEFORESTATION_FREE", label: "Deforestation-free evidence verified" },
  { category: "LEGALITY", label: "Legality evidence verified" },
];

const DOWNSTREAM_ROLES: EudrOperatorRole[] = ["DOWNSTREAM_OPERATOR", "TRADER"];
const DEAD_STATEMENTS: DdsStatus[] = ["WITHDRAWN", "REJECTED", "AMENDED"];

/** Plots over four hectares need a polygon, except for cattle (Article 2(28)). */
export function needsPolygon(plot: { commodity: EudrCommodity; areaHectares: number | null }): boolean {
  return plot.commodity !== "CATTLE" && plot.areaHectares !== null && plot.areaHectares > 4;
}

function statementProblem(statement: BatchFacts["statements"][number], facts: BatchFacts): string | null {
  if (statement.commodity !== facts.eudrCommodity) {
    return `${statement.externalId} is for a different commodity.`;
  }
  if (DOWNSTREAM_ROLES.includes(statement.operatorRole)) {
    return statement.upstreamReferences.length > 0
      ? null
      : `${statement.externalId} has no upstream reference number recorded.`;
  }
  if (statement.status !== "AVAILABLE" || !statement.referenceNumber) {
    return `${statement.externalId} has no reference number from the EU Information System yet.`;
  }
  if (statement.operatorRole === "OPERATOR" && !statement.verificationNumber) {
    return `${statement.externalId} has no verification number.`;
  }
  if (statement.netMassKg === null || statement.netMassKg < statement.coveredMassKg) {
    return `${statement.externalId} declares ${statement.netMassKg ?? 0} kg but its batches total ${statement.coveredMassKg} kg.`;
  }
  return null;
}

/** Everything that must be true before a batch may be approved, evaluated at the given time. */
export function evaluateBatch(facts: BatchFacts, now: Date): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const add = (id: string, label: string, passed: boolean, detail: string) => items.push({ id, label, passed, detail });

  const missing = [!facts.hsCode && "HS code", !facts.netMassKg && "net mass"].filter(Boolean);
  add("product", "HS code and net mass recorded", missing.length === 0, missing.length ? `Missing ${missing.join(" and ")}.` : `HS ${facts.hsCode}, ${facts.netMassKg} kg.`);

  if (!facts.eudrCommodity) {
    add("scope", "Outside EUDR scope", true, "No EUDR commodity is set, so due diligence is not required.");
    return items;
  }

  const live = facts.statements.filter((statement) => !DEAD_STATEMENTS.includes(statement.status));
  const problems = live.map((statement) => statementProblem(statement, facts));
  const goodIndex = problems.indexOf(null);
  const good = goodIndex >= 0 ? live[goodIndex] : null;
  const addStatement = () =>
    add(
      "statement",
      "Due diligence statement in place",
      good !== null,
      good ? `${good.externalId} · ${good.referenceNumber ?? good.upstreamReferences.join(", ")}` : (problems[0] ?? "No due diligence statement covers this batch."),
    );

  // Downstream operators and traders rely on the upstream statement and do not repeat the due diligence.
  if (good && DOWNSTREAM_ROLES.includes(good.operatorRole)) {
    addStatement();
    return items;
  }

  const datesKnown = facts.harvestStartDate !== null && facts.harvestEndDate !== null;
  add("production-dates", "Production dates recorded", datesKnown, datesKnown ? "Start and end dates are on file." : "Add the start and end dates of production.");

  const noPlots = facts.plots.length === 0;
  const plotCheck = (id: string, label: string, fails: (plot: BatchFacts["plots"][number]) => boolean, ok: string, bad: string) => {
    const failing = facts.plots.filter(fails).map((plot) => plot.externalId);
    add(id, label, !noPlots && failing.length === 0, noPlots ? "No production plots are linked." : failing.length ? `${bad} ${failing.join(", ")}.` : ok);
  };
  plotCheck(
    "plots",
    "Production plots mapped",
    (plot) => plot.commodity !== facts.eudrCommodity || plot.areaHectares === null || (needsPolygon(plot) && plot.geometryType !== "POLYGON"),
    `${facts.plots.length} linked.`,
    "Wrong commodity, no area, or over 4 ha without a polygon:",
  );
  plotCheck("deforestation", "Plots confirmed deforestation-free", (plot) => plot.deforestationFree !== true, "All plots pass.", "Not confirmed:");
  plotCheck("legality", "Plots confirmed legal", (plot) => plot.legalityVerified !== true, "All plots pass.", "Not confirmed:");

  for (const { category, label } of REQUIRED_EVIDENCE) {
    const ofCategory = facts.evidence.filter((item) => item.category === category);
    const verified = ofCategory.filter((item) => item.status === "VERIFIED");
    const current = verified.filter((item) => !item.expiresAt || item.expiresAt > now);
    const valid = current.filter((item) => item.hasFile);
    const detail = valid.length
      ? valid.map((item) => item.externalId).join(", ")
      : current.length
        ? `${current[0].externalId} is verified but has no file attached.`
        : verified.length
          ? `${verified[0].externalId} has expired.`
          : ofCategory.some((item) => item.status === "PENDING")
            ? "Uploaded, waiting for review."
            : "Nothing uploaded yet.";
    add(`evidence-${category.toLowerCase()}`, label, valid.length > 0, detail);
  }

  const waiting = facts.evidence.filter((item) => item.status === "PENDING" && !item.supplierLevel).map((item) => item.externalId);
  add("evidence-reviewed", "All submitted evidence reviewed", waiting.length === 0, waiting.length ? `Waiting for review: ${waiting.join(", ")}.` : "Nothing is waiting.");

  const { assessment } = facts;
  const riskOk = assessment !== null && (assessment.conclusion === "NEGLIGIBLE" || assessment.conclusion === "MITIGATED");
  add(
    "risk",
    "Risk assessed as negligible",
    riskOk,
    assessment ? `${assessment.externalId} concludes ${assessment.conclusion.toLowerCase().replaceAll("_", " ")}.` : "No risk assessment recorded.",
  );
  const open = assessment?.mitigations.filter((item) => item.status === "OPEN" || item.status === "IN_PROGRESS").length ?? 0;
  add("mitigation", "Mitigation measures closed", assessment !== null && open === 0, assessment === null ? "No risk assessment recorded." : open ? `${open} still open.` : "None open.");

  addStatement();
  return items;
}

export function isComplete(items: ChecklistItem[]): boolean {
  return items.every((item) => item.passed);
}

export function completionPercent(items: ChecklistItem[]): number {
  return Math.round((items.filter((item) => item.passed).length / items.length) * 100);
}
