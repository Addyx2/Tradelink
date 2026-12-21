import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { EbdlForm } from "@/components/forms/record-forms";
import { Panel } from "@/components/panel";
import { SectionHeader } from "@/components/section-header";
import { requireUser } from "@/lib/auth";
import { requireActor } from "@/lib/actor";
import { can } from "@/lib/workflow/permissions";

export default async function NewDocumentPage() {
  const [user, actor] = await Promise.all([requireUser(), requireActor()]);
  if (!can(actor.role, "manageBillsOfLading")) {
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
