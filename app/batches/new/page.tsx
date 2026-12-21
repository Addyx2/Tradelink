import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { BatchForm } from "@/components/forms/record-forms";
import { listSupplierOptions } from "@/lib/workflow/views";
import { Panel } from "@/components/panel";
import { SectionHeader } from "@/components/section-header";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/workflow/permissions";

export default async function NewBatchPage() {
  const user = await requireUser();
  if (!can(user.role, "manageBatches")) {
    redirect("/forbidden");
  }
  const suppliers = await listSupplierOptions(user);

  return (
    <DashboardShell user={user}>
      <SectionHeader eyebrow="Compliance" title="Add a batch" description="You can add plots, evidence and the risk assessment once the batch exists." />
      <Panel title="Details">
        <BatchForm suppliers={suppliers} />
      </Panel>
    </DashboardShell>
  );
}
