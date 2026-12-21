import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { FileLinks } from "@/components/evidence-list";
import { EbdlForm } from "@/components/forms/record-forms";
import { day } from "@/components/forms/fields";
import { Panel } from "@/components/panel";
import { SectionHeader } from "@/components/section-header";
import { StatusBadge } from "@/components/status-badge";
import { roleAccess } from "@/lib/access";
import { requireActor } from "@/lib/actor";
import { requireRole } from "@/lib/auth";
import { can } from "@/lib/workflow/permissions";
import { getEbdlRecord } from "@/lib/workflow/views";

export default async function DocumentPage({ params }: { params: { id: string } }) {
  const [user, actor] = await Promise.all([requireRole(roleAccess.documents), requireActor()]);
  const record = await getEbdlRecord(actor, params.id);
  if (!record) {
    notFound();
  }
  const released = record.shipments.find((shipment) => shipment.releasedAt);

  return (
    <DashboardShell user={user}>
      <div className="space-y-6">
        <SectionHeader eyebrow="Bill of lading" title={record.externalId} description={record.cargo} />
        <Panel title="Document" action={<StatusBadge status={record.status.toLowerCase()} />}>
          <dl className="mb-6 grid gap-4 text-sm md:grid-cols-3">
            {[["Shipper", record.shipper], ["Consignee", record.consignee], ["Carrier", record.carrier], ["Version", record.version], ["Issue date", day(record.issueDate)], ["Shipment", record.shipments.map((item) => item.externalId).join(", ") || "Not linked"]].map(([label, value]) => (
              <div key={label}><dt className="text-slate-500">{label}</dt><dd className="mt-1 font-medium text-slate-950">{value}</dd></div>
            ))}
          </dl>
          {record.files.length ? <FileLinks files={record.files} /> : <p className="text-sm text-slate-500">No document attached. One is needed before the shipment can be released.</p>}
        </Panel>
        {can(actor.role, "manageBillsOfLading") ? (
          <Panel title="Edit">
            {released ? <p className="text-sm text-slate-600">{released.externalId} has been released, so this document is locked. Withdraw the release to change it.</p> : <EbdlForm record={record} />}
          </Panel>
        ) : null}
      </div>
    </DashboardShell>
  );
}
