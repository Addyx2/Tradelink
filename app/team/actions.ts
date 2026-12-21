"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { UserRole as DbUserRole } from "@prisma/client";
import { roleAccess } from "@/lib/access";
import { isPartnerRole, requireRole, type AppSessionUser } from "@/lib/auth";
import { getText, isEmail } from "@/lib/form";
import { createPasswordLink } from "@/lib/password-links";
import { prisma } from "@/lib/prisma";
import type { UserRole } from "@/lib/types";

export interface TeamFormState {
  error?: string;
  /** A one-time link for the Trademaster to pass on. */
  link?: { path: string; email: string };
}

const ROLES: readonly UserRole[] = roleAccess.dashboard;

/** Users a Trademaster manages: their own organization and the partners it invited. */
function managedUsers(admin: AppSessionUser) {
  return { organization: { OR: [{ id: admin.organizationId }, { managedById: admin.organizationId }] } };
}

async function findOrCreatePartner(admin: AppSessionUser, name: string) {
  const existing = await prisma.organization.findFirst({
    where: { managedById: admin.organizationId, name: { equals: name, mode: "insensitive" } },
  });

  if (existing) {
    return existing;
  }

  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return prisma.organization.create({
    data: { name, slug: `${base || "partner"}-${randomBytes(3).toString("hex")}`, managedById: admin.organizationId },
  });
}

export async function inviteUserAction(_state: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const admin = await requireRole(roleAccess.team);
  const name = getText(formData, "name");
  const email = getText(formData, "email").toLowerCase();
  const role = ROLES.find((value) => value === getText(formData, "role"));
  const organizationName = getText(formData, "organizationName");

  if (!name || !isEmail(email) || !role) {
    return { error: "Enter a name, a valid email address and a role." };
  }

  if (isPartnerRole(role) && !organizationName) {
    return { error: "Enter the supplier's or client's organization." };
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  const isPendingInvite =
    existing && !existing.password && (await prisma.user.count({ where: { id: existing.id, ...managedUsers(admin) } })) === 1;

  if (existing && !isPendingInvite) {
    return { error: "Someone with that email already has an account." };
  }

  const organizationId = isPartnerRole(role) ? (await findOrCreatePartner(admin, organizationName)).id : admin.organizationId;
  const data = { name, role: role.toUpperCase() as DbUserRole, organizationId, disabledAt: null };
  const user = await prisma.user.upsert({ where: { email }, update: data, create: { ...data, email } });

  revalidatePath("/team");
  return { link: { path: await createPasswordLink(user.id), email } };
}

export async function createLinkAction(_state: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const admin = await requireRole(roleAccess.team);
  const user = await prisma.user.findFirst({
    where: { id: getText(formData, "userId"), disabledAt: null, ...managedUsers(admin) },
  });

  return user ? { link: { path: await createPasswordLink(user.id), email: user.email } } : { error: "Account not found." };
}

export async function setAccessAction(formData: FormData) {
  const admin = await requireRole(roleAccess.team);
  const userId = getText(formData, "userId");

  // Trademasters cannot lock themselves out.
  if (userId !== admin.id) {
    await prisma.user.updateMany({
      where: { id: userId, ...managedUsers(admin) },
      data: { disabledAt: getText(formData, "enabled") === "true" ? null : new Date(), sessionVersion: { increment: 1 } },
    });
  }

  revalidatePath("/team");
}

/** Returns the chosen partner's id, null for "nobody", or undefined if it is not one of theirs. */
async function getChosenPartnerId(admin: AppSessionUser, formData: FormData) {
  const id = getText(formData, "organizationId");

  if (!id) {
    return null;
  }

  return (await prisma.organization.findFirst({ where: { id, managedById: admin.organizationId }, select: { id: true } }))?.id;
}

export async function linkSupplierAction(_state: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const admin = await requireRole(roleAccess.team);
  const supplierId = getText(formData, "recordId");
  const accountOrganizationId = await getChosenPartnerId(admin, formData);

  if (accountOrganizationId === undefined) {
    return { error: "Organization not found." };
  }

  if (accountOrganizationId && (await prisma.supplier.count({ where: { accountOrganizationId, id: { not: supplierId } } }))) {
    return { error: "That organization is already linked to another supplier." };
  }

  await prisma.supplier.updateMany({
    where: { id: supplierId, organizationId: admin.organizationId },
    data: { accountOrganizationId },
  });
  revalidatePath("/team");
  return {};
}

export async function linkShipmentAction(_state: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const admin = await requireRole(roleAccess.team);
  const clientOrganizationId = await getChosenPartnerId(admin, formData);

  if (clientOrganizationId === undefined) {
    return { error: "Organization not found." };
  }

  await prisma.shipment.updateMany({
    where: { id: getText(formData, "recordId"), organizationId: admin.organizationId },
    data: { clientOrganizationId },
  });
  revalidatePath("/team");
  return {};
}
