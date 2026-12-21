import { notFound } from "next/navigation";
import { setupAction } from "@/app/setup/actions";
import { AuthForm, Field } from "@/components/auth-form";
import { SectionHeader } from "@/components/section-header";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { isSetupOpen } from "@/lib/setup";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (!(await isSetupOpen())) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-md py-10">
      <SectionHeader
        eyebrow="Tradelink"
        title="Create the first account"
        description="This makes you the Giants.earth Trademaster. You can then invite your team, suppliers and clients. This page closes once you finish."
      />
      <AuthForm action={setupAction} submitLabel="Create account">
        <Field label="Setup code" name="code" type="password" autoComplete="off" required />
        <Field label="Your name" name="name" autoComplete="name" required />
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          required
        />
      </AuthForm>
    </div>
  );
}
