import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { EvidenceForm } from "@/components/evidence-form";
import { EvidenceList } from "@/components/evidence-list";
import { SupplierForm } from "@/components/forms/record-forms";
import { Disclosure, Panel } from "@/components/panel";
import { SectionHeader } from "@/components/section-header";
import { StatusBadge } from "@/components/status-badge";
import { roleAccess } from "@/lib/access";
import { requireActor } from "@/lib/actor";
import { requireRole } from "@/lib/auth";
import { can } from "@/lib/workflow/permissions";
import { getSupplierRecord } from "@/lib/workflow/views";

export default async function SupplierPage({ params }: { params: { id: string } }) {
  const [user, actor] = await Promise.all([requireRole(roleAccess.suppliers), requireActor()]);
  const supplier = await getSupplierRecord(actor, params.id);
  if (!supplier) {
    notFound();
  }

  return (
    <DashboardShell user={user}>
      <div className="space-y-6">
        <SectionHeader eyebrow={supplier.externalId} title={supplier.name} description={supplier.country} />
        {can(actor.role, "manageSuppliers") ? <Panel title="Details"><SupplierForm supplier={supplier} /></Panel> : null}
        <Panel title="Supplier-wide evidence">
          <p className="mb-4 text-sm text-slate-600">Licences and certificates here count towards every batch from this supplier.</p>
          <EvidenceList items={supplier.complianceEvidence} canReview={can(actor.role, "reviewEvidence")} />
          {can(actor.role, "uploadEvidence") ? (
            <Disclosure label="Add evidence"><EvidenceForm targets={[[`supplier:${supplier.externalId}`, `${supplier.name}, all batches`]]} /></Disclosure>
          ) : null}
        </Panel>
        <Panel title="Batches">
          {supplier.batches.length === 0 ? <p className="text-sm text-slate-500">No batches yet.</p> : null}
          <ul className="space-y-3">
            {supplier.batches.map((batch) => (
              <li key={batch.id} className="flex items-center justify-between gap-3 text-sm">
                <Link href={`/batches/${batch.externalId}`} className="font-medium text-ocean hover:text-sky-900">{batch.externalId} · {batch.commodity}</Link>
                <StatusBadge status={batch.complianceStatus.toLowerCase()} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </DashboardShell>
  );
}
