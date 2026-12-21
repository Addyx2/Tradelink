import { redirect, notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { BatchForm } from "@/components/forms/record-forms";
import { getBatchWorkspace, listSupplierOptions } from "@/lib/workflow/views";
import { Panel } from "@/components/panel";
import { SectionHeader } from "@/components/section-header";
import { requireUser } from "@/lib/auth";
import { requireActor } from "@/lib/actor";
import { can } from "@/lib/workflow/permissions";

export default async function EditBatchPage({ params }: { params: { id: string } }) {
  const [user, actor] = await Promise.all([requireUser(), requireActor()]);
  if (!can(actor.role, "manageBatches")) {
    redirect("/forbidden");
  }
  const [workspace, suppliers] = await Promise.all([getBatchWorkspace(actor, params.id), listSupplierOptions(actor)]);
  if (!workspace) {
    notFound();
  }

  return (
    <DashboardShell user={user}>
      <SectionHeader eyebrow="Compliance" title={`Edit ${workspace.batch.externalId}`} description="Editing an approved batch sends it back to review." />
      <Panel title="Details">
        <BatchForm batch={workspace.batch} supplierId={workspace.batch.supplier.externalId} suppliers={suppliers} />
      </Panel>
    </DashboardShell>
  );
}
