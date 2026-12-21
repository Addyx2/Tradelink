import { NextResponse } from "next/server";
import { finishUpload } from "@/lib/workflow/files";
import { withActor } from "@/lib/workflow/http";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  return withActor(request, async (actor) => NextResponse.json(await finishUpload(actor, params.id)));
}
