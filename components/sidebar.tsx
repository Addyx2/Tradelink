import Link from "next/link";
import { signOutAction } from "@/app/sign-in/actions";
import type { AppSessionUser } from "@/lib/auth";
import { getNavigationForRole, getRoleLabel } from "@/lib/role-config";

export function Sidebar({ user }: { user: AppSessionUser }) {
  const navigation = getNavigationForRole(user.role);
  return (
    <aside className="border-b border-slate-200 bg-white px-6 py-6 lg:min-h-screen lg:border-b-0 lg:border-r">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">{user.organizationName}</p>
        <h1 className="mt-2 text-2xl font-semibold text-ocean">Tradelink</h1>
        <p className="mt-2 text-sm text-slate-600">Shipment telemetry, eBDL orchestration, and EUDR readiness in one control tower.</p>
      </div>

      <div className="mb-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
        <p className="font-medium text-slate-950">{user.name}</p>
        <p className="mt-1 text-slate-600">{getRoleLabel(user.role)}</p>
        <p className="mt-1 text-slate-500">{user.email}</p>
        <form action={signOutAction} className="mt-3">
          <button type="submit" className="font-medium text-ocean hover:text-sky-900">Sign out</button>
        </form>
      </div>

      <nav className="space-y-2">
        {navigation.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="block rounded-xl px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
