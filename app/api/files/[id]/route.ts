import { NextResponse } from "next/server";
import { findReadableFile } from "@/lib/workflow/file-access";
import { readChunks } from "@/lib/workflow/files";
import { withActor } from "@/lib/workflow/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return withActor(request, async (actor) => {
    const file = await findReadableFile(actor, params.id);
    if (!file) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
    const chunks = readChunks(file.id);
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const { done, value } = await chunks.next();
        if (done) {
          controller.close();
        } else {
          controller.enqueue(value);
        }
      },
    });
    return new Response(body, {
      headers: {
        "Content-Type": file.contentType,
        "Content-Length": String(file.sizeBytes),
        // Always download. Showing an uploaded file inside the app could run content someone hid in it.
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  });
}
