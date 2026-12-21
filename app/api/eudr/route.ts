import { NextResponse } from "next/server";
import { roleAccess } from "@/lib/access";
import { withRole } from "@/lib/auth";
import { getEudrOverview } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const GET = withRole(roleAccess.eudr, async (user) => NextResponse.json({ data: await getEudrOverview(user) }));
