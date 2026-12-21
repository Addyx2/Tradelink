import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { EbdlForm } from "@/components/forms/record-forms";
import { Panel } from "@/components/panel";
import { SectionHeader } from "@/components/section-header";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/workflow/permissions";

export default async function NewDocumentPage() {
  const user = await requireUser();
  if (!can(user.role, "manageBillsOfLading")) {
    redirect("/forbidden");
  }

  return (
    <DashboardShell user={user}>
      <SectionHeader eyebrow="Trade docs" title="Add a bill of lading" description="It stays awaiting release until its shipment is released." />
      <Panel title="Details">
        <EbdlForm />
      </Panel>
    </DashboardShell>
  );
}
