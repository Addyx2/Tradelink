import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { SupplierForm } from "@/components/forms/record-forms";
import { Panel } from "@/components/panel";
import { SectionHeader } from "@/components/section-header";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/workflow/permissions";

export default async function NewSupplierPage() {
  const user = await requireUser();
  if (!can(user.role, "manageSuppliers")) {
    redirect("/forbidden");
  }

  return (
    <DashboardShell user={user}>
      <SectionHeader eyebrow="Ecosystem" title="Add a supplier" description="Suppliers own batches and production plots." />
      <Panel title="Details">
        <SupplierForm />
      </Panel>
    </DashboardShell>
  );
}
