"use server";

import { redirect } from "next/navigation";
import type { AuthFormState } from "@/components/auth-form";
import { getPassword, getText, isEmail } from "@/lib/form";
import { getPasswordProblem, hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { isSetupCode, isSetupOpen } from "@/lib/setup";

export async function setupAction(_state: AuthFormState, formData: FormData): Promise<AuthFormState> {
  if (!(await isSetupOpen())) {
    return { error: "Setup is already complete. Sign in instead." };
  }

  if (!isSetupCode(getText(formData, "code"))) {
    return { error: "That setup code is not right." };
  }

  const name = getText(formData, "name");
  const email = getText(formData, "email").toLowerCase();
  const password = getPassword(formData, "password");
  const problem = getPasswordProblem(password);

  if (!name || !isEmail(email)) {
    return { error: "Enter your name and a valid email address." };
  }

  if (problem) {
    return { error: problem };
  }

  const account = { name, password: await hashPassword(password), role: "TRADEMASTER" as const, disabledAt: null };

  const organization = await prisma.organization.upsert({
    where: { slug: "giants-earth" },
    update: {},
    create: { name: "Giants.earth", slug: "giants-earth" },
  });
  await prisma.user.upsert({
    where: { email },
    update: { ...account, organizationId: organization.id, sessionVersion: { increment: 1 } },
    create: { ...account, email, organizationId: organization.id },
  });

  redirect("/sign-in?passwordSet=1");
}
