import { NextResponse } from "next/server";
import { roleAccess } from "@/lib/access";
import { withRole } from "@/lib/auth";
import { getShipmentDetails } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const GET = withRole<{ params: Promise<{ id: string }> }>(roleAccess.shipmentDetail, async (user, _request, context) => {
  const params = await context.params;
  const shipment = await getShipmentDetails(user, params.id);

  if (!shipment) {
    return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
  }

  return NextResponse.json({ data: shipment });
});
