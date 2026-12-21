import Link from "next/link";

interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description: string;
  action?: { href: string; label: string } | null;
}

export function SectionHeader({ eyebrow, title, description, action }: SectionHeaderProps) {
  return (
    <div className="mb-6">
      {eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">{eyebrow}</p> : null}
      <h2 className="mt-2 text-3xl font-semibold text-slate-950">{title}</h2>
      <p className="mt-2 max-w-3xl text-sm text-slate-600">{description}</p>
      {action ? <Link href={action.href} className="btn-primary mt-4">{action.label}</Link> : null}
    </div>
  );
}
