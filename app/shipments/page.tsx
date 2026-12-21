import { DashboardShell } from "@/components/dashboard-shell";
import { SectionHeader } from "@/components/section-header";
import { ShipmentCard } from "@/components/shipment-card";
import { requireRole } from "@/lib/auth";
import { roleAccess } from "@/lib/access";
import { listShipments } from "@/lib/queries";
import { can } from "@/lib/workflow/permissions";

export default async function ShipmentsPage() {
  const user = await requireRole(roleAccess.shipments);
  const shipments = await listShipments(user);

  return (
    <DashboardShell user={user}>
      <div>
        <SectionHeader
          eyebrow="Operations"
          title="Shipment fleet visibility"
          description="Monitor active lanes, identify cargo at risk, and drill into telemetry or document readiness for every shipment."
          action={can(user.role, "manageShipments") ? { href: "/shipments/new", label: "Add shipment" } : null}
        />
        <div className="space-y-4">
          {shipments.map((shipment) => (
            <ShipmentCard key={shipment.id} shipment={shipment} />
          ))}
        </div>
      </div>
    </DashboardShell>
  );
}
