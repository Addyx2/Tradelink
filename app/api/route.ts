import { NextResponse } from "next/server";
import { roleAccess } from "@/lib/access";
import { withRole } from "@/lib/auth";
import { listDashboardMetrics } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const GET = withRole(roleAccess.dashboard, async (user) =>
  NextResponse.json({
    product: "Tradelink",
    metrics: await listDashboardMetrics(user),
    endpoints: ["/api/shipments", "/api/shipments/[id]", "/api/batches", "/api/eudr", "/api/documents", "/api/suppliers"],
  }),
);
