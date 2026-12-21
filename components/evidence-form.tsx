import { EvidenceCategory } from "@prisma/client";
import { addEvidence } from "@/app/actions";
import { ActionForm } from "@/components/forms/action-form";
import { enumOptions, Field, Select } from "@/components/forms/fields";
import { FileUpload } from "@/components/forms/file-upload";

export function EvidenceForm({ targets }: { targets: Array<[value: string, label: string]> }) {
  return (
    <ActionForm action={addEvidence} submitLabel="Submit evidence">
      <div className="grid gap-4 md:grid-cols-2">
        <Select label="What it supports" name="target" required options={targets} />
        <Select label="Category" name="category" required options={enumOptions(EvidenceCategory)} />
        <Field label="Title" name="title" required maxLength={200} placeholder="Satellite forest-loss report" />
        <Field label="Issued by" name="issuedBy" maxLength={200} />
        <Field label="Issue date" name="issuedAt" type="date" />
        <Field label="Expiry date" name="expiresAt" type="date" />
      </div>
      <FileUpload required />
    </ActionForm>
  );
}
