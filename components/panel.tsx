import type { ReactNode } from "react";

export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="card p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-slate-950">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A form tucked behind a button until it is needed. */
export function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="mt-4 border-t border-slate-200 pt-4">
      <summary className="cursor-pointer text-sm font-medium text-ocean hover:text-sky-900">{label}</summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}
