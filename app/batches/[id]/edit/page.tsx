import { redirect, notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { BatchForm } from "@/components/forms/record-forms";
import { getBatchWorkspace, listSupplierOptions } from "@/lib/workflow/views";
import { Panel } from "@/components/panel";
import { SectionHeader } from "@/components/section-header";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/workflow/permissions";

export default async function EditBatchPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const user = await requireUser();
  if (!can(user.role, "manageBatches")) {
    redirect("/forbidden");
  }
  const [workspace, suppliers] = await Promise.all([getBatchWorkspace(user, params.id), listSupplierOptions(user)]);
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
