"use server";

import { redirect } from "next/navigation";
import type { AuthFormState } from "@/components/auth-form";
import { getPassword, getText } from "@/lib/form";
import { getPasswordProblem } from "@/lib/password";
import { setPasswordFromLink } from "@/lib/password-links";

export async function setPasswordAction(_state: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const password = getPassword(formData, "password");
  const problem = getPasswordProblem(password);

  if (problem) {
    return { error: problem };
  }

  if (password !== getPassword(formData, "confirmPassword")) {
    return { error: "The two passwords do not match." };
  }

  if (!(await setPasswordFromLink(getText(formData, "token"), password))) {
    return { error: "This link has expired or was already used. Ask your Trademaster for a new one." };
  }

  redirect("/sign-in?passwordSet=1");
}
