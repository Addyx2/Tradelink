import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { ShipmentForm } from "@/components/forms/record-forms";
import { getShipmentOptions } from "@/lib/workflow/views";
import { Panel } from "@/components/panel";
import { SectionHeader } from "@/components/section-header";
import { requireUser } from "@/lib/auth";
import { requireActor } from "@/lib/actor";
import { can } from "@/lib/workflow/permissions";

export default async function NewShipmentPage() {
  const [user, actor] = await Promise.all([requireUser(), requireActor()]);
  if (!can(actor.role, "manageShipments")) {
    redirect("/forbidden");
  }
  const options = await getShipmentOptions(actor);

  return (
    <DashboardShell user={user}>
      <SectionHeader eyebrow="Operations" title="Add a shipment" description="The shipment starts at port and can be released once its batches are approved." />
      <Panel title="Details">
        <ShipmentForm options={options} />
      </Panel>
    </DashboardShell>
  );
}
