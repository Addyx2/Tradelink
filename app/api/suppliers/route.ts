import { NextResponse } from "next/server";
import { roleAccess } from "@/lib/access";
import { withRole } from "@/lib/auth";
import { listSuppliers } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const GET = withRole(roleAccess.suppliers, async (user) => NextResponse.json({ data: await listSuppliers(user) }));
