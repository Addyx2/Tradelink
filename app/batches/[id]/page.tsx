import { CountryRiskLevel, DdsStatus, EudrActivityType, EudrOperatorRole, RiskConclusion } from "@prisma/client";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addMitigation, assessRisk, checkPlot, closeMitigation, createPlot, createStatement, decideBatch, linkPlot, unlinkPlot, updateStatement } from "@/app/actions";
import { DashboardShell } from "@/components/dashboard-shell";
import { EvidenceForm } from "@/components/evidence-form";
import { EvidenceList } from "@/components/evidence-list";
import { ActionForm } from "@/components/forms/action-form";
import { day, enumOptions, Field, moment, Select, sentence, TextArea } from "@/components/forms/fields";
import { Disclosure, Panel } from "@/components/panel";
import { SectionHeader } from "@/components/section-header";
import { StatusBadge } from "@/components/status-badge";
import { roleAccess } from "@/lib/access";
import { requireActor } from "@/lib/actor";
import { requireRole } from "@/lib/auth";
import { isComplete } from "@/lib/workflow/checklist";
import { RISK_CRITERIA } from "@/lib/workflow/eudr";
import { can } from "@/lib/workflow/permissions";
import { getBatchWorkspace } from "@/lib/workflow/views";

const checkOptions: Array<[string, string]> = [["", "Not checked"], ["yes", "Yes"], ["no", "No"]];
const checkValue = (value: boolean | null) => (value === null ? "" : value ? "yes" : "no");

export default async function BatchPage({ params }: { params: { id: string } }) {
  const [user, actor] = await Promise.all([requireRole(roleAccess.batches), requireActor()]);
  const workspace = await getBatchWorkspace(actor, params.id);
  if (!workspace) {
    notFound();
  }
  const { batch, checklist, evidence, otherPlots } = workspace;
  const id = batch.externalId;
  const released = batch.shipments.find(({ shipment }) => shipment.releasedAt)?.shipment;
  const allowed = (permission: Parameters<typeof can>[1]) => !released && can(actor.role, permission);
  const [assessment, ...olderAssessments] = batch.riskAssessments;
  const complete = isComplete(checklist);
  const inScope = batch.eudrCommodity !== null;
  const originCode = batch.plots[0]?.plot.countryCode;

  return (
    <DashboardShell user={user}>
      <div className="space-y-6">
        <SectionHeader eyebrow="Batch" title={`${id} · ${batch.commodity}`} description={`${batch.volume} from ${batch.supplier.name}, ${batch.originCountry}`} />

        {released ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
            This batch is locked because shipment {released.externalId} has been released. A trademaster can withdraw the release to make changes.
          </p>
        ) : null}

        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <Panel title="Release checklist" action={<StatusBadge status={batch.complianceStatus.toLowerCase()} />}>
            <ul className="space-y-3">
              {checklist.map((item) => (
                <li key={item.id} className="flex gap-3 text-sm">
                  <span className={item.passed ? "badge-success h-fit" : "badge-warning h-fit"}>{item.passed ? "Done" : "Open"}</span>
                  <span><span className="font-medium text-slate-950">{item.label}</span><span className="block text-slate-600">{item.detail}</span></span>
                </li>
              ))}
            </ul>
          </Panel>

          <div className="space-y-6">
            <Panel title="Details" action={allowed("manageBatches") ? <Link href={`/batches/${id}/edit`} className="btn-secondary">Edit</Link> : undefined}>
              <dl className="space-y-3 text-sm">
                {[
                  ["EUDR commodity", batch.eudrCommodity ? sentence(batch.eudrCommodity) : "Not covered"],
                  ["HS code", batch.hsCode ?? "Missing"],
                  ["Net mass", batch.netMassKg ? `${batch.netMassKg} kg` : "Missing"],
                  ["Produced", batch.harvestStartDate && batch.harvestEndDate ? `${day(batch.harvestStartDate)} to ${day(batch.harvestEndDate)}` : "Missing"],
                  ["Shipments", batch.shipments.map(({ shipment }) => shipment.externalId).join(", ") || "None yet"],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4"><dt className="text-slate-500">{label}</dt><dd className="font-medium text-slate-950">{value}</dd></div>
                ))}
              </dl>
            </Panel>

            <Panel title="Compliance decision">
              {batch.approvals.length ? (
                <ul className="space-y-3 text-sm text-slate-600">
                  {batch.approvals.slice(0, 5).map((approval) => (
                    <li key={approval.id}>
                      <span className="font-medium text-slate-950">{approval.decision === "REVOKED" ? "Sent back to review" : approval.decision === "REJECTED" ? "Blocked" : "Approved"}</span> · {approval.decidedBy}, {moment(approval.createdAt)}
                      {approval.note ? <span className="block">{approval.note}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-slate-500">No decision yet.</p>}
              {allowed("approveBatch") ? (
                <div className="mt-4 space-y-4 border-t border-slate-200 pt-4">
                  {batch.approvals[0]?.decision === "APPROVED" ? null : complete ? (
                    <ActionForm action={decideBatch.bind(null, id)} submitLabel="Approve batch">
                      <input type="hidden" name="decision" value="APPROVED" />
                      <Field label="Note" name="note" maxLength={1000} />
                    </ActionForm>
                  ) : <p className="text-sm text-slate-600">You can approve this batch once every item on the checklist is done.</p>}
                  <details>
                    <summary className="cursor-pointer text-sm font-medium text-rose-700">Block this batch</summary>
                    <ActionForm action={decideBatch.bind(null, id)} submitLabel="Block batch" tone="danger" className="mt-3 space-y-3">
                      <input type="hidden" name="decision" value="REJECTED" />
                      <TextArea label="Reason" name="note" required maxLength={1000} />
                    </ActionForm>
                  </details>
                </div>
              ) : null}
            </Panel>
          </div>
        </div>

        <Panel title="Evidence">
          <EvidenceList items={evidence} canReview={allowed("reviewEvidence")} />
          {allowed("uploadEvidence") ? (
            <Disclosure label="Add evidence">
              <EvidenceForm
                targets={[
                  [`batch:${id}`, `Batch ${id}`],
                  ...batch.plots.map(({ plot }): [string, string] => [`plot:${plot.externalId}`, `Plot ${plot.externalId}`]),
                  [`supplier:${batch.supplier.externalId}`, `${batch.supplier.name}, all batches`],
                ]}
              />
            </Disclosure>
          ) : null}
        </Panel>

        {inScope ? (
          <>
            <Panel title="Production plots">
              {batch.plots.length === 0 ? <p className="text-sm text-slate-500">No plots linked yet.</p> : null}
              <ul className="space-y-4">
                {batch.plots.map(({ plot }) => (
                  <li key={plot.id} className="rounded-2xl border border-slate-200 p-4 text-sm">
                    <p className="font-medium text-slate-950">{plot.externalId}{plot.name ? ` · ${plot.name}` : ""}</p>
                    <p className="mt-1 text-slate-600">
                      {[plot.countryCode, plot.region, sentence(plot.geometryType), plot.areaHectares && `${plot.areaHectares} ha`].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mt-1 text-slate-600">
                      Deforestation-free: {plot.deforestationFree === null ? "not checked" : plot.deforestationFree ? "yes" : "no"}{plot.deforestationSource ? ` (${plot.deforestationSource})` : ""} · Legal: {plot.legalityVerified === null ? "not checked" : plot.legalityVerified ? "yes" : "no"}
                    </p>
                    <div className="mt-3 flex flex-wrap items-start gap-4">
                      {allowed("checkPlots") ? (
                        <details className="flex-1">
                          <summary className="cursor-pointer font-medium text-ocean">Record checks</summary>
                          <ActionForm action={checkPlot.bind(null, plot.externalId)} submitLabel="Save checks" keepValues className="mt-3 space-y-3">
                            <div className="grid gap-4 md:grid-cols-3">
                              <Select label="No deforestation since 31 Dec 2020" name="deforestationFree" defaultValue={checkValue(plot.deforestationFree)} options={checkOptions} />
                              <Field label="Based on" name="deforestationSource" maxLength={300} defaultValue={plot.deforestationSource ?? ""} placeholder="Satellite report, July 2026" />
                              <Select label="Produced legally" name="legalityVerified" defaultValue={checkValue(plot.legalityVerified)} options={checkOptions} />
                            </div>
                          </ActionForm>
                        </details>
                      ) : null}
                      {allowed("addPlots") ? <ActionForm action={unlinkPlot.bind(null, id, plot.externalId)} submitLabel="Remove from batch" tone="secondary" className="space-y-2" /> : null}
                    </div>
                  </li>
                ))}
              </ul>
              {allowed("addPlots") ? (
                <Disclosure label="Add a plot">
                  <ActionForm action={createPlot.bind(null, id)} submitLabel="Add plot">
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field label="Plot name" name="name" maxLength={200} />
                      <Field label="Country code" name="countryCode" required minLength={2} maxLength={2} placeholder="GH" />
                      <Field label="Region" name="region" maxLength={200} />
                      <Field label="Area in hectares" name="areaHectares" type="number" min={0.0001} step="any" required />
                    </div>
                    <TextArea label="Location as GeoJSON" name="geojson" required rows={6} className="font-mono" placeholder='{"type":"Point","coordinates":[-2.301118,5.795402]}' hint="Longitude first, at least six decimals. Plots over 4 hectares need a polygon." />
                  </ActionForm>
                </Disclosure>
              ) : null}
              {allowed("addPlots") && otherPlots.length ? (
                <Disclosure label="Use a plot already on file">
                  <ActionForm action={linkPlot.bind(null, id)} submitLabel="Link plot">
                    <Select label="Plot" name="plotId" required options={otherPlots.map((plot): [string, string] => [plot.externalId, `${plot.externalId}${plot.name ? ` · ${plot.name}` : ""}`])} />
                  </ActionForm>
                </Disclosure>
              ) : null}
            </Panel>

            <Panel title="Risk assessment" action={assessment ? <span className="badge-neutral">{sentence(assessment.conclusion)}</span> : undefined}>
              {assessment ? (
                <>
                  <p className="text-sm text-slate-600">{assessment.externalId} · {sentence(assessment.countryRisk)} country risk · {assessment.assessedBy}{assessment.assessedAt ? `, ${day(assessment.assessedAt)}` : ""}</p>
                  <dl className="mt-4 space-y-2 text-sm">
                    {Object.entries((assessment.criteria ?? {}) as Record<string, string>).map(([key, finding]) => (
                      <div key={key}><dt className="font-medium text-slate-700">{RISK_CRITERIA[key as keyof typeof RISK_CRITERIA] ?? key}</dt><dd className="text-slate-600">{String(finding)}</dd></div>
                    ))}
                  </dl>
                  {assessment.mitigations.length ? (
                    <ul className="mt-4 space-y-3 text-sm">
                      {assessment.mitigations.map((measure) => (
                        <li key={measure.id} className="rounded-2xl border border-slate-200 p-4">
                          <p className="font-medium text-slate-950">{measure.description}</p>
                          <p className="mt-1 text-slate-600">{[sentence(measure.status), measure.owner, measure.dueDate && `due ${day(measure.dueDate)}`, measure.outcome].filter(Boolean).join(" · ")}</p>
                          {allowed("assessRisk") && (measure.status === "OPEN" || measure.status === "IN_PROGRESS") ? (
                            <ActionForm action={closeMitigation.bind(null, id, measure.id)} submitLabel="Mark complete" tone="secondary" className="mt-3 space-y-3">
                              <Field label="Outcome" name="outcome" required maxLength={1000} />
                            </ActionForm>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {olderAssessments.length ? <p className="mt-4 text-sm text-slate-500">Replaces {olderAssessments.map((item) => item.externalId).join(", ")}.</p> : null}
                </>
              ) : <p className="text-sm text-slate-500">No assessment yet.</p>}
              {allowed("assessRisk") ? (
                <>
                  {assessment ? (
                    <Disclosure label="Add a mitigation measure">
                      <ActionForm action={addMitigation.bind(null, id)} submitLabel="Add measure">
                        <TextArea label="Measure" name="description" required maxLength={1000} />
                        <div className="grid gap-4 md:grid-cols-2">
                          <Field label="Owner" name="owner" maxLength={200} />
                          <Field label="Due date" name="dueDate" type="date" />
                        </div>
                      </ActionForm>
                    </Disclosure>
                  ) : null}
                  <Disclosure label={assessment ? "Record a new assessment" : "Assess risk"}>
                    <ActionForm action={assessRisk.bind(null, id)} submitLabel="Save assessment">
                      <div className="grid gap-4 md:grid-cols-2">
                        <Select label="EU country risk level" name="countryRisk" required defaultValue={assessment?.countryRisk ?? "STANDARD"} options={enumOptions(CountryRiskLevel)} />
                        <Select label="Conclusion" name="conclusion" required defaultValue="PENDING" options={enumOptions(RiskConclusion)} />
                      </div>
                      {Object.entries(RISK_CRITERIA).map(([key, label]) => <TextArea key={key} label={label} name={key} required rows={2} />)}
                      <TextArea label="Notes" name="notes" />
                    </ActionForm>
                  </Disclosure>
                </>
              ) : null}
            </Panel>

            <Panel title="Due diligence statements">
              {batch.statements.length === 0 ? <p className="text-sm text-slate-500">No statement yet.</p> : null}
              <ul className="space-y-4">
                {batch.statements.map(({ statement }) => (
                  <li key={statement.id} className="rounded-2xl border border-slate-200 p-4 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-medium text-slate-950">{statement.externalId} · {statement.productDescription}</p>
                      <StatusBadge status={statement.status.toLowerCase()} />
                    </div>
                    <p className="mt-1 text-slate-600">
                      {[sentence(statement.operatorRole), sentence(statement.activityType), statement.countryOfProduction, statement.netMassKg && `${statement.netMassKg} kg`, statement.upstreamReferences.length > 0 && `relies on ${statement.upstreamReferences.join(", ")}`].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mt-1 text-slate-600">{statement.referenceNumber ? `Reference ${statement.referenceNumber}, verification ${statement.verificationNumber ?? "not recorded"}` : "No reference number yet"}</p>
                    {allowed("manageStatements") ? (
                      <details className="mt-3">
                        <summary className="cursor-pointer font-medium text-ocean">Record filing result</summary>
                        <ActionForm action={updateStatement.bind(null, statement.externalId)} submitLabel="Save" keepValues className="mt-3 space-y-3">
                          <div className="grid gap-4 md:grid-cols-3">
                            <Select label="Status" name="status" required defaultValue={statement.status} options={enumOptions(DdsStatus)} />
                            <Field label="Reference number" name="referenceNumber" maxLength={60} defaultValue={statement.referenceNumber ?? ""} />
                            <Field label="Verification number" name="verificationNumber" maxLength={60} defaultValue={statement.verificationNumber ?? ""} />
                          </div>
                        </ActionForm>
                      </details>
                    ) : null}
                  </li>
                ))}
              </ul>
              {allowed("manageStatements") ? (
                <Disclosure label="Add a statement">
                  <p className="mb-4 text-sm text-slate-600">File the statement in the EU Information System, then record its reference and verification numbers here. Tradelink does not file it for you.</p>
                  <ActionForm action={createStatement.bind(null, id)} submitLabel="Add statement">
                    <div className="grid gap-4 md:grid-cols-2">
                      <Select label="Your role for this product" name="operatorRole" required options={enumOptions(EudrOperatorRole)} hint="An operator is first to place the product on the EU market." />
                      <Select label="Activity" name="activityType" required options={enumOptions(EudrActivityType)} />
                      <Field label="Product description" name="productDescription" required maxLength={500} defaultValue={batch.commodity} />
                      <Field label="Country of production" name="countryOfProduction" required minLength={2} maxLength={2} placeholder="GH" defaultValue={originCode} />
                      <Field label="Net mass in kg" name="netMassKg" type="number" min={0} step="any" defaultValue={batch.netMassKg ?? ""} />
                      <Field label="Upstream reference numbers" name="upstreamReferences" hint="Downstream operators and traders only." />
                    </div>
                  </ActionForm>
                </Disclosure>
              ) : null}
            </Panel>
          </>
        ) : null}

        {can(actor.role, "viewAuditLog") ? <Link href={`/audit?record=${encodeURIComponent(id)}`} className="btn-secondary">See the audit log for this batch</Link> : null}
      </div>
    </DashboardShell>
  );
}
