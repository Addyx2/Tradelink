"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, type AppSessionUser as Actor } from "@/lib/auth";
import { WorkflowError } from "@/lib/workflow/errors";
import * as eudr from "@/lib/workflow/eudr";
import * as records from "@/lib/workflow/records";

export interface ActionState {
  error?: string;
  /** Changes on every success, so the form knows to clear itself. */
  savedAt?: number;
}

async function run<T>(work: (actor: Actor) => Promise<T>, next?: (result: T) => string): Promise<ActionState> {
  const actor = await requireUser();
  let result: T;
  try {
    result = await work(actor);
  } catch (error) {
    if (error instanceof WorkflowError) {
      return { error: error.message };
    }
    console.error(error);
    return { error: "Something went wrong and nothing was saved. Please try again." };
  }
  revalidatePath("/", "layout");
  if (next) {
    redirect(next(result));
  }
  return { savedAt: Date.now() };
}

const page = (section: string) => (id: string) => `/${section}/${encodeURIComponent(id)}`;

// Each action takes any bound record references, then the previous form state, then the form.

export async function createSupplier(_: ActionState, form: FormData) {
  return run((actor) => records.createSupplier(actor, form), page("suppliers"));
}
export async function updateSupplier(id: string, _: ActionState, form: FormData) {
  return run((actor) => records.updateSupplier(actor, id, form));
}

export async function createBatch(_: ActionState, form: FormData) {
  return run((actor) => records.createBatch(actor, form), page("batches"));
}
export async function updateBatch(id: string, _: ActionState, form: FormData) {
  return run((actor) => records.updateBatch(actor, id, form), page("batches"));
}

export async function createShipment(_: ActionState, form: FormData) {
  return run((actor) => records.createShipment(actor, form), page("shipments"));
}
export async function updateShipment(id: string, _: ActionState, form: FormData) {
  return run((actor) => records.updateShipment(actor, id, form), page("shipments"));
}
export async function updateShipmentStatus(id: string, _: ActionState, form: FormData) {
  return run((actor) => records.updateShipmentStatus(actor, id, form));
}
export async function releaseShipment(id: string, _: ActionState, _form: FormData) {
  return run((actor) => records.releaseShipment(actor, id));
}
export async function withdrawRelease(id: string, _: ActionState, form: FormData) {
  return run((actor) => records.withdrawRelease(actor, id, form));
}

export async function createEbdl(_: ActionState, form: FormData) {
  return run((actor) => records.createEbdl(actor, form), page("documents"));
}
export async function updateEbdl(id: string, _: ActionState, form: FormData) {
  return run((actor) => records.updateEbdl(actor, id, form));
}

export async function createPlot(batchId: string, _: ActionState, form: FormData) {
  return run((actor) => eudr.createPlot(actor, batchId, form));
}
export async function linkPlot(batchId: string, _: ActionState, form: FormData) {
  return run((actor) => eudr.linkPlot(actor, batchId, form));
}
export async function unlinkPlot(batchId: string, plotId: string, _: ActionState, _form: FormData) {
  return run((actor) => eudr.unlinkPlot(actor, batchId, plotId));
}
export async function checkPlot(plotId: string, _: ActionState, form: FormData) {
  return run((actor) => eudr.checkPlot(actor, plotId, form));
}

export async function addEvidence(_: ActionState, form: FormData) {
  return run((actor) => eudr.addEvidence(actor, form));
}
export async function reviewEvidence(id: string, _: ActionState, form: FormData) {
  return run((actor) => eudr.reviewEvidence(actor, id, form));
}

export async function assessRisk(batchId: string, _: ActionState, form: FormData) {
  return run((actor) => eudr.assessRisk(actor, batchId, form));
}
export async function addMitigation(batchId: string, _: ActionState, form: FormData) {
  return run((actor) => eudr.addMitigation(actor, batchId, form));
}
export async function closeMitigation(batchId: string, measureId: string, _: ActionState, form: FormData) {
  return run((actor) => eudr.closeMitigation(actor, batchId, measureId, form));
}

export async function createStatement(batchId: string, _: ActionState, form: FormData) {
  return run((actor) => eudr.createStatement(actor, batchId, form));
}
export async function updateStatement(id: string, _: ActionState, form: FormData) {
  return run((actor) => eudr.updateStatement(actor, id, form));
}
export async function decideBatch(batchId: string, _: ActionState, form: FormData) {
  return run((actor) => eudr.decideBatch(actor, batchId, form));
}
