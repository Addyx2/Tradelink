import { NextResponse } from "next/server";
import { WorkflowError } from "@/lib/workflow/errors";
import { startUpload } from "@/lib/workflow/files";
import { withActor } from "@/lib/workflow/http";

export async function POST(request: Request) {
  return withActor(request, async (actor) => {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new WorkflowError("The upload request was not understood.");
    }
    return NextResponse.json(await startUpload(actor, body), { status: 201 });
  });
}
