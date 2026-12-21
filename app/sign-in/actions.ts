"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import type { AuthFormState } from "@/components/auth-form";
import { getPassword, getSafeRedirectPath, getText } from "@/lib/form";

export async function signInAction(_state: AuthFormState, formData: FormData): Promise<AuthFormState> {
  try {
    await signIn("credentials", {
      email: getText(formData, "email"),
      password: getPassword(formData, "password"),
      redirectTo: getSafeRedirectPath(getText(formData, "callbackUrl")),
    });
  } catch (error) {
    // A successful sign-in throws a redirect, which must pass through.
    if (!(error instanceof AuthError)) {
      throw error;
    }

    if (error.type !== "CredentialsSignin") {
      console.error(error);
      return { error: "Sign-in is not working right now. Please try again shortly." };
    }

    return { error: "That email and password do not match. After 10 wrong attempts, an account is locked for 15 minutes." };
  }

  return {};
}

export async function signOutAction() {
  await signOut({ redirectTo: "/sign-in" });
}
