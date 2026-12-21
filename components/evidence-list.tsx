import type { ComplianceEvidence, StoredFile } from "@prisma/client";
import { reviewEvidence } from "@/app/actions";
import { ActionForm } from "@/components/forms/action-form";
import { day, sentence, TextArea } from "@/components/forms/fields";
import { StatusBadge } from "@/components/status-badge";

function fileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function FileLinks({ files }: { files: StoredFile[] }) {
  return (
    <ul className="space-y-1 text-sm">
      {files.map((file) => (
        <li key={file.id}>
          <a href={`/api/files/${file.id}`} className="font-medium text-ocean hover:text-sky-900">{file.fileName}</a>
          <span className="text-slate-500"> · {fileSize(file.sizeBytes)} · {file.uploadedBy}, {day(file.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}

type Item = ComplianceEvidence & { files: StoredFile[]; plot?: { externalId: string } | null; batch?: { externalId: string } | null };

export function EvidenceList({ items, canReview }: { items: Item[]; canReview: boolean }) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-500">No evidence yet.</p>;
  }
  const now = new Date();
  return (
    <ul className="space-y-4">
      {items.map((item) => {
        const expired = item.expiresAt !== null && item.expiresAt <= now;
        return (
          <li key={item.id} className="rounded-2xl border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium text-slate-950">{item.externalId} · {item.title}</p>
                <p className="mt-1 text-sm text-slate-600">
                  {[sentence(item.category), item.plot?.externalId ?? item.batch?.externalId ?? "Whole supplier", item.issuedBy, item.expiresAt && `expires ${day(item.expiresAt)}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              <StatusBadge status={expired && item.status === "VERIFIED" ? "expired" : item.status.toLowerCase()} />
            </div>
            <div className="mt-3">{item.files.length ? <FileLinks files={item.files} /> : <p className="text-sm text-slate-500">No file attached.</p>}</div>
            {item.verifiedBy ? <p className="mt-2 text-sm text-slate-600">{sentence(item.status)} by {item.verifiedBy}{item.verifiedAt ? `, ${day(item.verifiedAt)}` : ""}{item.reviewNote ? `: ${item.reviewNote}` : ""}</p> : null}
            {canReview && (item.status === "PENDING" || item.status === "VERIFIED") ? (
              <div className="mt-4 flex flex-wrap items-start gap-3">
                {item.status === "PENDING" ? (
                  <ActionForm action={reviewEvidence.bind(null, item.externalId)} submitLabel="Verify" className="space-y-2">
                    <input type="hidden" name="verdict" value="VERIFIED" />
                  </ActionForm>
                ) : null}
                <details className="flex-1">
                  <summary className="btn-secondary cursor-pointer">Reject</summary>
                  <ActionForm action={reviewEvidence.bind(null, item.externalId)} submitLabel="Reject evidence" tone="danger" className="mt-3 space-y-3">
                    <input type="hidden" name="verdict" value="REJECTED" />
                    <TextArea label="What needs fixing" name="note" required maxLength={1000} />
                  </ActionForm>
                </details>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
