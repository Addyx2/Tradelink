import { NextResponse } from "next/server";
import { getEudrOverview } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ data: await getEudrOverview() });
}
