import { NextResponse } from "next/server";
import { roleAccess } from "@/lib/access";
import { withRole } from "@/lib/auth";
import { listShipments } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const GET = withRole(roleAccess.shipments, async (user) => NextResponse.json({ data: await listShipments(user) }));
