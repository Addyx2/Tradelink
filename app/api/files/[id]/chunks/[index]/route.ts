import { storeChunk } from "@/lib/workflow/files";
import { withActor } from "@/lib/workflow/http";

export async function PUT(
  request: Request,
  props: { params: Promise<{ id: string; index: string }> }
) {
  const params = await props.params;
  return withActor(request, async (actor) => {
    await storeChunk(actor, params.id, Number(params.index), new Uint8Array(await request.arrayBuffer()));
    return new Response(null, { status: 204 });
  });
}
