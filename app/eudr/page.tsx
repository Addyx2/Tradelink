import { DashboardShell } from "@/components/dashboard-shell";
import { SectionHeader } from "@/components/section-header";
import { StatusBadge } from "@/components/status-badge";
import { TableCard } from "@/components/table-card";
import { requireRole } from "@/lib/auth";
import { roleAccess } from "@/lib/access";
import { getDashboardBatchesForRole } from "@/lib/role-config";
import { getEudrOverview, listBatches } from "@/lib/queries";
import type { EudrOverview } from "@/lib/types";

function label(value: string) {
  return value.replaceAll("_", " ");
}

function checkLabel(value: boolean | null) {
  return value === null ? "not checked" : value ? "yes" : "no";
}

function scopeToBatches(overview: EudrOverview, batchIds: Set<string>): EudrOverview {
  const plots = overview.plots.filter((plot) => plot.batchIds.some((id) => batchIds.has(id)));
  const plotIds = new Set(plots.map((plot) => plot.id));
  return {
    statements: overview.statements.filter((statement) => statement.batchIds.some((id) => batchIds.has(id))),
    plots,
    riskAssessments: overview.riskAssessments.filter((assessment) => batchIds.has(assessment.batchId)),
    evidence: overview.evidence.filter(
      (item) => (item.batchId && batchIds.has(item.batchId)) || (item.plotId && plotIds.has(item.plotId)),
    ),
  };
}

export default async function EudrPage({ searchParams }: { searchParams?: { role?: string } }) {
  const user = await requireRole(roleAccess.eudr, searchParams?.role);
  const [allBatches, fullOverview] = await Promise.all([listBatches(), getEudrOverview()]);
  const visibleBatchIds = new Set(getDashboardBatchesForRole(user, allBatches).map((batch) => batch.id));
  const overview = user.role === "supplier" ? scopeToBatches(fullOverview, visibleBatchIds) : fullOverview;

  return (
    <DashboardShell user={user}>
      <div className="space-y-6">
        <SectionHeader
          eyebrow="EUDR"
          title="EUDR compliance workspace"
          description="Due diligence statements, plot geolocation, Article 10 risk assessments, mitigation measures, and supporting evidence under Regulation (EU) 2023/1115."
        />

        <TableCard title="Due diligence statements">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Statement</th>
                <th className="px-5 py-3 font-medium">Batches</th>
                <th className="px-5 py-3 font-medium">Commodity · HS</th>
                <th className="px-5 py-3 font-medium">Activity</th>
                <th className="px-5 py-3 font-medium">Reference / verification</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {overview.statements.map((statement) => (
                <tr key={statement.id} className="border-t border-slate-200">
                  <td className="px-5 py-4 font-medium text-slate-950">{statement.id}</td>
                  <td className="px-5 py-4 text-slate-600">{statement.batchIds.join(", ")}</td>
                  <td className="px-5 py-4 text-slate-600">{label(statement.commodity)} · {statement.hsCode}</td>
                  <td className="px-5 py-4 text-slate-600">{label(statement.activityType)} ({label(statement.operatorRole)})</td>
                  <td className="px-5 py-4 text-slate-600">
                    {statement.referenceNumber ? `${statement.referenceNumber} / ${statement.verificationNumber ?? "—"}` : "Not yet filed"}
                  </td>
                  <td className="px-5 py-4"><StatusBadge status={statement.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>

        <TableCard title="Production plots (geolocation)">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Plot</th>
                <th className="px-5 py-3 font-medium">Country · region</th>
                <th className="px-5 py-3 font-medium">Geometry</th>
                <th className="px-5 py-3 font-medium">Area (ha)</th>
                <th className="px-5 py-3 font-medium">Deforestation-free</th>
                <th className="px-5 py-3 font-medium">Legality verified</th>
                <th className="px-5 py-3 font-medium">Batches</th>
              </tr>
            </thead>
            <tbody>
              {overview.plots.map((plot) => (
                <tr key={plot.id} className="border-t border-slate-200">
                  <td className="px-5 py-4 font-medium text-slate-950">{plot.id}{plot.name ? ` · ${plot.name}` : ""}</td>
                  <td className="px-5 py-4 text-slate-600">{plot.countryCode}{plot.region ? ` · ${plot.region}` : ""}</td>
                  <td className="px-5 py-4 text-slate-600">{plot.geometryType}</td>
                  <td className="px-5 py-4 text-slate-600">{plot.areaHectares ?? "—"}</td>
                  <td className="px-5 py-4 text-slate-600">{checkLabel(plot.deforestationFree)}</td>
                  <td className="px-5 py-4 text-slate-600">{checkLabel(plot.legalityVerified)}</td>
                  <td className="px-5 py-4 text-slate-600">{plot.batchIds.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>

        <div className="grid gap-6 lg:grid-cols-2">
          {overview.riskAssessments.map((assessment) => (
            <div key={assessment.id} className="card p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-slate-950">{assessment.id} · {assessment.batchId}</h3>
                <span className="badge-neutral">{label(assessment.conclusion)}</span>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                Country risk {assessment.countryRisk}{assessment.simplified ? " · simplified due diligence" : ""}
                {assessment.assessedAt ? ` · assessed ${assessment.assessedAt}` : ""}
              </p>
              <dl className="mt-4 space-y-2 text-sm">
                {Object.entries(assessment.criteria).map(([criterion, finding]) => (
                  <div key={criterion}>
                    <dt className="font-medium text-slate-700">{criterion}</dt>
                    <dd className="text-slate-600">{finding}</dd>
                  </div>
                ))}
              </dl>
              {assessment.mitigations.length > 0 && (
                <div className="mt-4">
                  <p className="text-sm font-medium text-slate-950">Mitigation measures</p>
                  <ul className="mt-2 space-y-2 text-sm text-slate-600">
                    {assessment.mitigations.map((measure) => (
                      <li key={measure.description}>
                        {measure.description} · {label(measure.status)}
                        {measure.dueDate ? ` · due ${measure.dueDate}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>

        <TableCard title="Compliance evidence">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Evidence</th>
                <th className="px-5 py-3 font-medium">Category</th>
                <th className="px-5 py-3 font-medium">Linked to</th>
                <th className="px-5 py-3 font-medium">Issued by</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {overview.evidence.map((item) => (
                <tr key={item.id} className="border-t border-slate-200">
                  <td className="px-5 py-4 font-medium text-slate-950">{item.title}</td>
                  <td className="px-5 py-4 text-slate-600">{label(item.category)}</td>
                  <td className="px-5 py-4 text-slate-600">{[item.batchId, item.plotId, item.supplierId].filter(Boolean).join(", ")}</td>
                  <td className="px-5 py-4 text-slate-600">{item.issuedBy ?? "—"}</td>
                  <td className="px-5 py-4"><StatusBadge status={item.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
      </div>
    </DashboardShell>
  );
}
