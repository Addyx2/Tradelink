import { redirect, notFound } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { ShipmentForm } from "@/components/forms/record-forms";
import { getShipmentOptions, getShipmentRecord } from "@/lib/workflow/views";
import { Panel } from "@/components/panel";
import { SectionHeader } from "@/components/section-header";
import { requireUser } from "@/lib/auth";
import { requireActor } from "@/lib/actor";
import { can } from "@/lib/workflow/permissions";

export default async function EditShipmentPage({ params }: { params: { id: string } }) {
  const [user, actor] = await Promise.all([requireUser(), requireActor()]);
  if (!can(actor.role, "manageShipments")) {
    redirect("/forbidden");
  }
  const [shipment, options] = await Promise.all([getShipmentRecord(actor, params.id), getShipmentOptions(actor)]);
  if (!shipment) {
    notFound();
  }

  return (
    <DashboardShell user={user}>
      <SectionHeader eyebrow="Operations" title={`Edit ${shipment.externalId}`} description="A released shipment must have its release withdrawn before it can be edited." />
      <Panel title="Details">
        <ShipmentForm
          shipment={shipment}
          linkedBatches={shipment.shipmentBatches.map(({ batch }) => batch.externalId)}
          ebdlId={shipment.ebdlRecord?.externalId}
          options={options}
        />
      </Panel>
    </DashboardShell>
  );
}
