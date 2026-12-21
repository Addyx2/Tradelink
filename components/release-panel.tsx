import { ShipmentStatus } from "@prisma/client";
import Link from "next/link";
import { releaseShipment, updateShipmentStatus, withdrawRelease } from "@/app/actions";
import { ActionForm } from "@/components/forms/action-form";
import { enumOptions, Field, moment, Select, TextArea } from "@/components/forms/fields";
import { Disclosure, Panel } from "@/components/panel";
import type { AppSessionUser as Actor } from "@/lib/auth";
import { can } from "@/lib/workflow/permissions";
import { getReleaseState } from "@/lib/workflow/views";

/** Release and status controls on the shipment page, for staff. */
export async function ReleasePanel({ actor, shipmentId }: { actor: Actor; shipmentId: string }) {
  if (actor.role === "client" || actor.role === "supplier") {
    return null;
  }
  const state = await getReleaseState(actor, shipmentId);
  if (!state) {
    return null;
  }
  return (
    <Panel
      title="Release"
      action={!state.releasedAt && can(actor.role, "manageShipments") ? <Link href={`/shipments/${encodeURIComponent(shipmentId)}/edit`} className="btn-secondary">Edit shipment</Link> : undefined}
    >
      {state.releasedAt ? (
        <p className="text-sm text-slate-600">Released by {state.releasedBy}, {moment(state.releasedAt)}.</p>
      ) : state.blockers.length ? (
        <>
          <p className="text-sm text-slate-600">Before this shipment can be released:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">{state.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul>
        </>
      ) : (
        <p className="text-sm text-slate-600">Every batch is approved and the bill of lading is on file. This shipment is ready to release.</p>
      )}

      {can(actor.role, "releaseShipment") && !state.releasedAt && state.blockers.length === 0 ? (
        <ActionForm action={releaseShipment.bind(null, shipmentId)} submitLabel="Release shipment" className="mt-4 space-y-3">
          <p className="text-sm text-slate-600">Releasing issues the bill of lading, shows it to the client and locks the linked batches.</p>
        </ActionForm>
      ) : null}
      {can(actor.role, "releaseShipment") && state.releasedAt ? (
        <Disclosure label="Withdraw the release">
          <ActionForm action={withdrawRelease.bind(null, shipmentId)} submitLabel="Withdraw release" tone="danger">
            <TextArea label="Reason" name="reason" required maxLength={500} />
          </ActionForm>
        </Disclosure>
      ) : null}
      {can(actor.role, "updateShipmentStatus") ? (
        <Disclosure label="Update status">
          <ActionForm action={updateShipmentStatus.bind(null, shipmentId)} submitLabel="Save status">
            <Select key={state.status} label="Status" name="status" required defaultValue={state.status} options={enumOptions(ShipmentStatus)} />
            <Field label="Alert" name="note" maxLength={500} hint="Shown in the shipment's action queue." />
          </ActionForm>
        </Disclosure>
      ) : null}
    </Panel>
  );
}
