import { NextResponse } from "next/server";
import { listDashboardMetrics } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    product: "Tradelink",
    metrics: await listDashboardMetrics(),
    endpoints: ["/api/shipments", "/api/shipments/[id]", "/api/batches", "/api/eudr", "/api/documents", "/api/suppliers"],
  });
}
