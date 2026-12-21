import { Prisma } from "@prisma/client";
import type { AppSessionUser as Actor } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { WorkflowError } from "@/lib/workflow/errors";
import { can, type Permission } from "@/lib/workflow/permissions";

export type Tx = Prisma.TransactionClient;

export function assertCan(actor: Actor, permission: Permission) {
  if (!can(actor.role, permission)) {
    throw new WorkflowError("Your role does not allow this.");
  }
}

/** Runs a change and its audit entries as one unit: either both are saved or neither is. */
export async function change<T>(actor: Actor, permission: Permission, work: (tx: Tx) => Promise<T>): Promise<T> {
  assertCan(actor, permission);
  return prisma.$transaction(work, { timeout: 20_000, maxWait: 10_000 });
}

export interface AuditEntry {
  action: string;
  entityType: "supplier" | "batch" | "plot" | "evidence" | "risk_assessment" | "statement" | "shipment" | "ebdl" | "file";
  entityId: string;
  summary: string;
  /** Other records this change concerns, so that it shows up when the log is filtered to them. */
  related?: string[];
  details?: Prisma.InputJsonValue;
}

export async function audit(tx: Tx, actor: Actor, { related = [], ...entry }: AuditEntry) {
  await tx.auditLog.create({
    data: {
      ...entry,
      relatedIds: [...new Set([entry.entityId, ...related])],
      actorId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      actorRole: actor.role,
      organizationId: actor.operatorOrganizationId,
    },
  });
}

/** Lists the fields that actually changed, as { field: { from, to } }. */
export function diff<T extends Record<string, unknown>>(before: Record<string, unknown>, after: T): Record<string, { from: any; to: any }> {
  const plain = (value: unknown) => (value instanceof Date ? value.toISOString() : (value ?? null));
  return Object.fromEntries(
    Object.keys(after)
      .filter((key) => plain(before[key]) !== plain(after[key]))
      .map((key) => [key, { from: plain(before[key]), to: plain(after[key]) }]),
  );
}

const NUMBERED_TABLES = {
  SUP: "Supplier",
  BAT: "Batch",
  SHP: "Shipment",
  PLT: "ProductionPlot",
  RA: "EudrRiskAssessment",
  DDS: "DueDiligenceStatement",
  EV: "ComplianceEvidence",
} as const;

/** Next reference in a series, such as BAT-2404. The advisory lock stops two people getting the same one. */
export async function nextExternalId(tx: Tx, organizationId: string, series: keyof typeof NUMBERED_TABLES, qualifier?: string): Promise<string> {
  const prefix = qualifier ? `${series}-${qualifier}-` : `${series}-`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${organizationId}:${prefix}`}))`;
  const rows = await tx.$queryRaw<Array<{ suffix: string }>>`
    SELECT substring("externalId" from ${prefix.length + 1}::int) AS suffix
    FROM ${Prisma.raw(`"${NUMBERED_TABLES[series]}"`)}
    WHERE "organizationId" = ${organizationId}
      AND "externalId" LIKE ${`${prefix}%`}
      AND substring("externalId" from ${prefix.length + 1}::int) ~ '^[0-9]{1,9}$'`;
  const highest = rows.reduce((max, row) => Math.max(max, Number(row.suffix)), 0);
  const width = rows.length ? Math.max(...rows.map((row) => row.suffix.length)) : 4;
  return `${prefix}${String(highest + 1).padStart(width, "0")}`;
}
