import { NextResponse } from "next/server";
import { getEudrOverview } from "@/lib/queries";

export async function GET() {
  return NextResponse.json({ data: await getEudrOverview() });
}
