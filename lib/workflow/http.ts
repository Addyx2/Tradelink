import { NextResponse } from "next/server";
import { getSession, type AppSessionUser as Actor } from "@/lib/auth";
import { WorkflowError } from "@/lib/workflow/errors";

/** Runs an API handler for a signed-in person and turns workflow errors into readable responses. */
export async function withActor(request: Request, work: (actor: Actor) => Promise<Response>): Promise<Response> {
  // These routes rely on the session cookie, so refuse writes sent from another site.
  const origin = request.headers.get("origin");
  if (request.method !== "GET" && origin && new URL(origin).host !== (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))) {
    return NextResponse.json({ error: "Request blocked." }, { status: 403 });
  }
  const actor = (await getSession())?.user;
  if (!actor) {
    return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  }
  try {
    return await work(actor);
  } catch (error) {
    if (error instanceof WorkflowError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error(error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
