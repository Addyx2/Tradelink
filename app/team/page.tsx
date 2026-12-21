import { linkShipmentAction, linkSupplierAction, setAccessAction } from "@/app/team/actions";
import { InviteForm, PartnerLinkForm, PasswordLinkForm } from "@/app/team/forms";
import { DashboardShell } from "@/components/dashboard-shell";
import { SectionHeader } from "@/components/section-header";
import { TableCard } from "@/components/table-card";
import { roleAccess } from "@/lib/access";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getRoleLabel } from "@/lib/role-config";
import type { UserRole } from "@/lib/types";

export default async function TeamPage() {
  const user = await requireRole(roleAccess.team);
  const [organizations, suppliers, shipments] = await Promise.all([
    prisma.organization.findMany({
      where: { OR: [{ id: user.organizationId }, { managedById: user.organizationId }] },
      orderBy: { name: "asc" },
      include: { users: { orderBy: { name: "asc" } } },
    }),
    prisma.supplier.findMany({ where: { organizationId: user.organizationId }, orderBy: { name: "asc" } }),
    prisma.shipment.findMany({ where: { organizationId: user.organizationId }, orderBy: { externalId: "asc" } }),
  ]);

  const partners = organizations.filter((organization) => organization.id !== user.organizationId);
  const partnersWithRole = (role: "SUPPLIER" | "CLIENT") =>
    partners
      .filter((partner) => partner.users.some((member) => member.role === role))
      .map((partner) => ({ value: partner.id, label: partner.name }));
  const supplierOptions = partnersWithRole("SUPPLIER");
  const clientOptions = partnersWithRole("CLIENT");
  const members = organizations.flatMap((organization) =>
    organization.users.map((member) => ({ ...member, organizationName: organization.name })),
  );

  return (
    <DashboardShell user={user}>
      <div className="space-y-6">
        <SectionHeader
          eyebrow="Administration"
          title="Team and access"
          description="Invite people, and choose which supplier and client organizations can see which records."
        />

        <InviteForm
          roles={roleAccess.dashboard.map((role) => ({ value: role, label: getRoleLabel(role) }))}
          partnerNames={partners.map((partner) => partner.name)}
        />

        <TableCard title="People">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Name</th>
                <th className="px-5 py-3 font-medium">Role</th>
                <th className="px-5 py-3 font-medium">Organization</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Access</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.id} className="border-t border-slate-200 align-top">
                  <td className="px-5 py-4">
                    <p className="font-medium text-slate-950">{member.name}</p>
                    <p className="text-slate-500">{member.email}</p>
                  </td>
                  <td className="px-5 py-4 text-slate-600">{getRoleLabel(member.role.toLowerCase() as UserRole)}</td>
                  <td className="px-5 py-4 text-slate-600">{member.organizationName}</td>
                  <td className="px-5 py-4 text-slate-600">
                    {member.disabledAt ? "Access removed" : member.password ? "Active" : "Has not set a password"}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap items-start gap-2">
                      {member.disabledAt ? null : (
                        <PasswordLinkForm userId={member.id} label={member.password ? "Reset password" : "New invite link"} />
                      )}
                      {member.id === user.id ? null : (
                        <form action={setAccessAction}>
                          <input type="hidden" name="userId" value={member.id} />
                          <input type="hidden" name="enabled" value={String(Boolean(member.disabledAt))} />
                          <button type="submit" className="rounded-lg px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-50">
                            {member.disabledAt ? "Restore access" : "Remove access"}
                          </button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableCard>

        <div className="grid gap-6 xl:grid-cols-2">
          <TableCard title="Which organization signs in as each supplier">
            <table className="min-w-full text-left text-sm">
              <tbody>
                {suppliers.map((supplier) => (
                  <tr key={supplier.id} className="border-t border-slate-200">
                    <td className="px-5 py-4 font-medium text-slate-950">{supplier.name}</td>
                    <td className="px-5 py-4">
                      <PartnerLinkForm
                        action={linkSupplierAction}
                        recordId={supplier.id}
                        recordLabel={supplier.name}
                        currentOrganizationId={supplier.accountOrganizationId}
                        partners={supplierOptions}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>

          <TableCard title="Which client can see each shipment">
            <table className="min-w-full text-left text-sm">
              <tbody>
                {shipments.map((shipment) => (
                  <tr key={shipment.id} className="border-t border-slate-200">
                    <td className="px-5 py-4">
                      <p className="font-medium text-slate-950">{shipment.externalId}</p>
                      <p className="text-slate-500">{shipment.route}</p>
                    </td>
                    <td className="px-5 py-4">
                      <PartnerLinkForm
                        action={linkShipmentAction}
                        recordId={shipment.id}
                        recordLabel={shipment.externalId}
                        currentOrganizationId={shipment.clientOrganizationId}
                        partners={clientOptions}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableCard>
        </div>
      </div>
    </DashboardShell>
  );
}
