import { NextResponse } from "next/server";
import { roleAccess } from "@/lib/access";
import { withRole } from "@/lib/auth";
import { listBatches } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const GET = withRole(roleAccess.batches, async (user) => NextResponse.json({ data: await listBatches(user) }));
