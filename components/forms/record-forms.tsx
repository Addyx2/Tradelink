import { EudrCommodity, ForestRisk, type Batch, type EbdlRecord, type Shipment, type Supplier } from "@prisma/client";
import { createBatch, createEbdl, createShipment, createSupplier, updateBatch, updateEbdl, updateShipment, updateSupplier } from "@/app/actions";
import { ActionForm } from "@/components/forms/action-form";
import { day, enumOptions, Field, Select } from "@/components/forms/fields";
import { FileUpload } from "@/components/forms/file-upload";

const grid = "grid gap-4 md:grid-cols-2";

export function SupplierForm({ supplier }: { supplier?: Supplier }) {
  return (
    <ActionForm action={supplier ? updateSupplier.bind(null, supplier.externalId) : createSupplier} submitLabel={supplier ? "Save changes" : "Add supplier"} keepValues>
      <div className={grid}>
        <Field label="Name" name="name" required maxLength={200} defaultValue={supplier?.name} />
        <Field label="Country" name="country" required maxLength={100} defaultValue={supplier?.country} />
        <Field label="Trust score" name="trustScore" type="number" min={0} max={100} defaultValue={supplier?.trustScore} hint="Your own rating, from 0 to 100." />
      </div>
    </ActionForm>
  );
}

export function BatchForm({ batch, supplierId, suppliers }: { batch?: Batch; supplierId?: string; suppliers: Array<{ externalId: string; name: string }> }) {
  return (
    <ActionForm action={batch ? updateBatch.bind(null, batch.externalId) : createBatch} submitLabel={batch ? "Save changes" : "Add batch"} keepValues>
      <div className={grid}>
        <Select label="Supplier" name="supplierId" required defaultValue={supplierId ?? ""} options={[["", "Choose a supplier"], ...suppliers.map((item): [string, string] => [item.externalId, item.name])]} />
        <Field label="Commodity" name="commodity" required maxLength={200} placeholder="Cocoa beans" defaultValue={batch?.commodity} />
        <Field label="Volume" name="volume" required maxLength={100} placeholder="18.4 MT" defaultValue={batch?.volume} />
        <Field label="Net mass in kg" name="netMassKg" type="number" min={0} step="any" defaultValue={batch?.netMassKg ?? ""} hint="Needed before approval." />
        <Field label="Country of origin" name="originCountry" required maxLength={100} defaultValue={batch?.originCountry} />
        <Field label="Coordinates" name="coordinates" maxLength={100} placeholder="5.8012, -2.3124" defaultValue={batch?.coordinates} />
        <Select label="Forest risk" name="forestRisk" required defaultValue={batch?.forestRisk ?? "MEDIUM"} options={enumOptions(ForestRisk)} />
        <Select
          label="EUDR commodity"
          name="eudrCommodity"
          defaultValue={batch?.eudrCommodity ?? ""}
          options={[["", "Not covered by EUDR"], ...enumOptions(EudrCommodity)]}
          hint="Choosing one turns on the due diligence checks."
        />
        <Field label="HS code" name="hsCode" pattern="\d{4,10}" title="4 to 10 digits" placeholder="1801" defaultValue={batch?.hsCode ?? ""} hint="Needed before approval. Digits only." />
        <div className="grid grid-cols-2 gap-4">
          <Field label="Produced from" name="harvestStartDate" type="date" defaultValue={day(batch?.harvestStartDate)} />
          <Field label="Produced to" name="harvestEndDate" type="date" defaultValue={day(batch?.harvestEndDate)} />
        </div>
      </div>
    </ActionForm>
  );
}

export function ShipmentForm({
  shipment,
  linkedBatches = [],
  ebdlId,
  options,
}: {
  shipment?: Shipment;
  linkedBatches?: string[];
  ebdlId?: string;
  options: { batches: Batch[]; documents: EbdlRecord[]; clients: Array<{ id: string; name: string }> };
}) {
  return (
    <ActionForm action={shipment ? updateShipment.bind(null, shipment.externalId) : createShipment} submitLabel={shipment ? "Save changes" : "Add shipment"} keepValues>
      <div className={grid}>
        <Field label="Origin" name="origin" required maxLength={200} placeholder="Tema, Ghana" defaultValue={shipment?.origin} />
        <Field label="Destination" name="destination" required maxLength={200} placeholder="Hamburg, Germany" defaultValue={shipment?.destination} />
        <Field label="Carrier" name="carrier" required maxLength={200} defaultValue={shipment?.carrier} />
        <Field label="Vessel or vehicle" name="vehicle" required maxLength={200} defaultValue={shipment?.vehicle} />
        <Field label="ETA (UTC)" name="eta" type="datetime-local" required defaultValue={shipment?.eta.toISOString().slice(0, 16)} />
        <Field label="Risk score" name="riskScore" type="number" min={0} max={100} defaultValue={shipment?.riskScore} hint="Your own rating, from 0 to 100." />
        <Select label="Bill of lading" name="ebdlId" defaultValue={ebdlId ?? ""} options={[["", "Add later"], ...options.documents.map((item): [string, string] => [item.externalId, `${item.externalId} · ${item.consignee}`])]} hint="Needed before release." />
        <Select label="Client" name="clientOrganizationId" defaultValue={shipment?.clientOrganizationId ?? ""} options={[["", "No client access"], ...options.clients.map((item): [string, string] => [item.id, item.name])]} hint="This client can follow the shipment." />
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Batches on this shipment</legend>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          {options.batches.map((batch) => (
            <label key={batch.id} className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700">
              <input type="checkbox" name="batchIds" value={batch.externalId} defaultChecked={linkedBatches.includes(batch.externalId)} />
              {batch.externalId} · {batch.commodity} · {batch.volume}
            </label>
          ))}
          {options.batches.length === 0 ? <p className="text-sm text-slate-500">No batches yet.</p> : null}
        </div>
      </fieldset>
    </ActionForm>
  );
}

export function EbdlForm({ record }: { record?: EbdlRecord }) {
  return (
    <ActionForm action={record ? updateEbdl.bind(null, record.externalId) : createEbdl} submitLabel={record ? "Save changes" : "Add bill of lading"} keepValues>
      <div className={grid}>
        {record ? null : <Field label="Bill of lading number" name="reference" required maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9._\-]*" title="Letters, digits, dots, dashes and underscores" hint="The number printed on the document." />}
        <Field label="Version" name="version" required maxLength={20} defaultValue={record?.version ?? "v1.0"} />
        <Field label="Issue date" name="issueDate" type="date" required defaultValue={day(record?.issueDate)} />
        <Field label="Shipper" name="shipper" required maxLength={200} defaultValue={record?.shipper} />
        <Field label="Consignee" name="consignee" required maxLength={200} defaultValue={record?.consignee} />
        <Field label="Carrier" name="carrier" required maxLength={200} defaultValue={record?.carrier} />
        <Field label="Cargo" name="cargo" required maxLength={500} defaultValue={record?.cargo} />
      </div>
      <FileUpload label={record ? "Add documents" : "Documents"} />
    </ActionForm>
  );
}
