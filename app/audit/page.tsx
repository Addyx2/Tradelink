import Link from "next/link";
import { DashboardShell } from "@/components/dashboard-shell";
import { moment, sentence } from "@/components/forms/fields";
import { SectionHeader } from "@/components/section-header";
import { TableCard } from "@/components/table-card";
import { roleAccess } from "@/lib/access";
import { requireActor } from "@/lib/actor";
import { requireRole } from "@/lib/auth";
import { AUDIT_PAGE_SIZE, listAuditLog } from "@/lib/workflow/views";

export default async function AuditPage({ searchParams }: { searchParams?: { record?: string; page?: string } }) {
  const [user, actor] = await Promise.all([requireRole(roleAccess.audit), requireActor()]);
  const record = searchParams?.record?.trim().toUpperCase() || undefined;
  const page = Math.min(Math.max(1, Math.floor(Number(searchParams?.page)) || 1), 100_000);
  const { entries, total } = await listAuditLog(actor, { entityId: record, page });
  const pageLink = (target: number) => `/audit?${new URLSearchParams({ ...(record ? { record } : {}), page: String(target) })}`;

  return (
    <DashboardShell user={user}>
      <div className="space-y-6">
        <SectionHeader eyebrow="Audit" title="Audit log" description="Every change made in Tradelink, who made it and when. Entries cannot be edited or deleted." />
        <form className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="font-medium text-slate-700">Record</span>
            <input name="record" defaultValue={record} placeholder="BAT-2401" className="field" />
          </label>
          <button className="btn-secondary">Filter</button>
          {record ? <Link href="/audit" className="btn-secondary">Show all</Link> : null}
        </form>
        <TableCard title={`${total} ${total === 1 ? "entry" : "entries"}`}>
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">When</th>
                <th className="px-5 py-3 font-medium">Who</th>
                <th className="px-5 py-3 font-medium">What</th>
                <th className="px-5 py-3 font-medium">Details</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id} className="border-t border-slate-200 align-top">
                  <td className="whitespace-nowrap px-5 py-4 text-slate-600">{moment(entry.createdAt)}</td>
                  <td className="px-5 py-4 text-slate-600"><span className="font-medium text-slate-950">{entry.actorName}</span><br />{sentence(entry.actorRole)}</td>
                  <td className="px-5 py-4 text-slate-950">{entry.summary}</td>
                  <td className="px-5 py-4 text-slate-600">
                    {entry.details ? (
                      <details>
                        <summary className="cursor-pointer text-ocean">Show</summary>
                        <pre className="mt-2 max-h-72 max-w-md overflow-auto whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-xs">{JSON.stringify(entry.details, null, 2)}</pre>
                      </details>
                    ) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>
        <div className="flex gap-3">
          {page > 1 ? <Link href={pageLink(page - 1)} className="btn-secondary">Newer</Link> : null}
          {page * AUDIT_PAGE_SIZE < total ? <Link href={pageLink(page + 1)} className="btn-secondary">Older</Link> : null}
        </div>
      </div>
    </DashboardShell>
  );
}
