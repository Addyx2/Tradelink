import { NextResponse } from "next/server";
import { roleAccess } from "@/lib/access";
import { withRole } from "@/lib/auth";
import { listDocuments } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const GET = withRole(roleAccess.documents, async (user) => NextResponse.json({ data: await listDocuments(user) }));
