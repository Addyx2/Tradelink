import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import type { UserRole } from "@/lib/types";

/** The signed-in person making a change, with the organization whose records they work on. */
export interface Actor {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  /** The trading organization that owns the records, not a supplier's or client's own login organization. */
  organizationId: string;
  /** The person's own login organization. */
  loginOrganizationId: string;
  /** Set for supplier accounts: the only supplier whose records they may touch. */
  supplierId: string | null;
}

export async function getActor(): Promise<Actor | null> {
  const session = await getSession();
  if (!session) {
    return null;
  }
  const { user } = session;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    organizationId: user.operatorOrganizationId,
    loginOrganizationId: user.organizationId,
    supplierId: user.supplierId,
  };
}

export async function requireActor(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) {
    redirect("/sign-in");
  }
  return actor;
}
