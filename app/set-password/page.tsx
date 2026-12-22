import type { Metadata } from "next";
import { setPasswordAction } from "@/app/set-password/actions";
import { AuthForm, Field } from "@/components/auth-form";
import { SectionHeader } from "@/components/section-header";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { getPasswordLinkUser } from "@/lib/password-links";

// The address contains a one-time token, so never send it to another site.
export const metadata: Metadata = { title: "Set your password · Tradelink", referrer: "no-referrer" };

export default async function SetPasswordPage(props: { searchParams: Promise<{ token?: string | string[] }> }) {
  const searchParams = await props.searchParams;
  const token = [searchParams.token].flat()[0] ?? "";
  const user = await getPasswordLinkUser(token);

  if (!user) {
    return (
      <div className="mx-auto max-w-md py-10">
        <SectionHeader
          eyebrow="Tradelink"
          title="This link no longer works"
          description="It has expired or was already used. Ask your Giants.earth Trademaster for a new one."
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md py-10">
      <SectionHeader eyebrow="Tradelink" title="Set your password" description={`For ${user.name}, signing in as ${user.email}.`} />
      <AuthForm action={setPasswordAction} submitLabel="Save password">
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="username" autoComplete="username" value={user.email} />
        <Field
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          required
        />
        <Field label="Repeat password" name="confirmPassword" type="password" autoComplete="new-password" required />
      </AuthForm>
    </div>
  );
}
