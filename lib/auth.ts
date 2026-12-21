import { cache } from "react";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import type { UserRole } from "@/lib/types";

export interface AppSessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organizationId: string;
  organizationName: string;
  /**
   * The trading organization whose records this user works with. For staff this is
   * their own organization. For suppliers and clients it is the one that invited them.
   */
  operatorOrganizationId: string;
  /** The Supplier record this user's organization signs in as, if any. */
  supplierId: string | null;
}

export interface AuthSession {
  user: AppSessionUser;
}

export function isPartnerRole(role: UserRole) {
  return role === "supplier" || role === "client";
}

/** The signed-in user as the database has them now, or null. */
export const getSession = cache(async (): Promise<AuthSession | null> => {
  const session = await auth();

  if (!session?.user?.id) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: { organization: { include: { supplierAccount: { select: { id: true } } } } },
  });

  if (!user || user.disabledAt || user.sessionVersion !== session.user.sessionVersion) {
    return null;
  }

  const role = user.role.toLowerCase() as UserRole;
  const { organization } = user;

  // Staff roles only exist inside a trading organization.
  if (organization.managedById && !isPartnerRole(role)) {
    return null;
  }

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role,
      organizationId: organization.id,
      organizationName: organization.name,
      operatorOrganizationId: organization.managedById ?? organization.id,
      supplierId: role === "supplier" ? (organization.supplierAccount?.id ?? null) : null,
    },
  };
});

/** For pages and server actions: redirects to sign-in when signed out. */
export async function requireUser(): Promise<AppSessionUser> {
  const session = await getSession();

  if (!session) {
    redirect("/sign-in");
  }

  return session.user;
}

/** For pages and server actions: also redirects when the role is not allowed. */
export async function requireRole(allowedRoles: readonly UserRole[]): Promise<AppSessionUser> {
  const user = await requireUser();

  if (!allowedRoles.includes(user.role)) {
    redirect("/forbidden");
  }

  return user;
}

/** For API routes: answers 401 or 403 instead of redirecting. */
export function withRole<Context = unknown>(
  allowedRoles: readonly UserRole[],
  handler: (user: AppSessionUser, request: Request, context: Context) => Promise<Response>,
) {
  return async (request: Request, context: Context): Promise<Response> => {
    const session = await getSession();

    if (!session) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    }

    if (!allowedRoles.includes(session.user.role)) {
      return NextResponse.json({ error: "You do not have access to this" }, { status: 403 });
    }

    return handler(session.user, request, context);
  };
}
