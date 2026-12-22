import { redirect } from "next/navigation";
import { signInAction } from "@/app/sign-in/actions";
import { AuthForm, Field } from "@/components/auth-form";
import { SectionHeader } from "@/components/section-header";
import { getSession } from "@/lib/auth";
import { getSafeRedirectPath } from "@/lib/form";

export default async function SignInPage(
  props: { searchParams: Promise<{ callbackUrl?: string | string[]; passwordSet?: string }> }
) {
  const searchParams = await props.searchParams;
  const callbackUrl = getSafeRedirectPath([searchParams.callbackUrl].flat()[0]);

  if (await getSession()) {
    redirect(callbackUrl);
  }

  return (
    <div className="mx-auto max-w-md py-10">
      <SectionHeader
        eyebrow="Tradelink"
        title="Sign in"
        description={
          searchParams.passwordSet
            ? "Your password is saved. Sign in with it below."
            : "Accounts are by invitation. If you need access or a new password, ask your Giants.earth Trademaster for a link."
        }
      />
      <AuthForm action={signInAction} submitLabel="Sign in">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
      </AuthForm>
    </div>
  );
}
