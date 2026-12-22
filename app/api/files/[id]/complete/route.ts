import { NextResponse } from "next/server";
import { finishUpload } from "@/lib/workflow/files";
import { withActor } from "@/lib/workflow/http";

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return withActor(request, async (actor) => NextResponse.json(await finishUpload(actor, params.id)));
}
