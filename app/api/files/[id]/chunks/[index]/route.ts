import { storeChunk } from "@/lib/workflow/files";
import { withActor } from "@/lib/workflow/http";

export async function PUT(request: Request, { params }: { params: { id: string; index: string } }) {
  return withActor(request, async (actor) => {
    await storeChunk(actor, params.id, Number(params.index), new Uint8Array(await request.arrayBuffer()));
    return new Response(null, { status: 204 });
  });
}
