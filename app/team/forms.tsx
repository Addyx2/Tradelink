"use client";

import { useState } from "react";
import { createLinkAction, inviteUserAction, type TeamFormState } from "@/app/team/actions";
import { Field, SubmitButton, inputClassName } from "@/components/auth-form";
import { useServerForm } from "@/components/use-server-form";

interface Option {
  value: string;
  label: string;
}

const smallButtonClassName = "rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-200";

function FormResult({ state }: { state: TeamFormState }) {
  const [copiedPath, setCopiedPath] = useState<string>();

  if (state.error) {
    return <p role="alert" className="text-sm text-rose-700">{state.error}</p>;
  }

  if (!state.link) {
    return null;
  }

  const { path, email } = state.link;
  const url = `${window.location.origin}${path}`;

  return (
    <div role="status" className="space-y-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
      <p>Send this link to {email}. It works once, for 7 days, and is not shown again.</p>
      <input readOnly aria-label="Password link" value={url} onFocus={(event) => event.target.select()} className={inputClassName} />
      <button
        type="button"
        className={smallButtonClassName}
        onClick={() => navigator.clipboard.writeText(url).then(() => setCopiedPath(path))}
      >
        {copiedPath === path ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

export function InviteForm({ roles, partnerNames }: { roles: Option[]; partnerNames: string[] }) {
  const { state, pending, formProps } = useServerForm(inviteUserAction, {});
  const [role, setRole] = useState("");

  return (
    <form {...formProps} className="card space-y-4 p-6">
      <h3 className="text-lg font-semibold text-slate-950">Invite someone</h3>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Name" name="name" autoComplete="off" required />
        <Field label="Email" name="email" type="email" autoComplete="off" required />
        <label className="block text-sm font-medium text-slate-700">
          Role
          <select name="role" required value={role} onChange={(event) => setRole(event.target.value)} className={inputClassName}>
            <option value="" disabled>Choose a role</option>
            {roles.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        {role === "supplier" || role === "client" ? (
          <Field
            label="Their organization"
            name="organizationName"
            list="partner-names"
            autoComplete="off"
            hint="Pick an existing one or type a new name."
            required
          />
        ) : null}
        <datalist id="partner-names">
          {partnerNames.map((name) => <option key={name} value={name} />)}
        </datalist>
      </div>
      <FormResult state={state} />
      <SubmitButton pending={pending}>Create invite link</SubmitButton>
    </form>
  );
}

export function PasswordLinkForm({ userId, label }: { userId: string; label: string }) {
  const { state, formProps } = useServerForm(createLinkAction, {});

  return (
    <form {...formProps} className="space-y-2">
      <input type="hidden" name="userId" value={userId} />
      <button type="submit" className={smallButtonClassName}>{label}</button>
      <FormResult state={state} />
    </form>
  );
}

export function PartnerLinkForm({
  action,
  recordId,
  recordLabel,
  currentOrganizationId,
  partners,
}: {
  action: (state: TeamFormState, formData: FormData) => Promise<TeamFormState>;
  recordId: string;
  recordLabel: string;
  currentOrganizationId: string | null;
  partners: Option[];
}) {
  const { state, formProps } = useServerForm(action, {});

  return (
    <form {...formProps} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="recordId" value={recordId} />
      <select
        key={currentOrganizationId}
        name="organizationId"
        aria-label={`Organization with access to ${recordLabel}`}
        defaultValue={currentOrganizationId ?? ""}
        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
      >
        <option value="">Nobody</option>
        {partners.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <button type="submit" className={smallButtonClassName}>Save</button>
      <FormResult state={state} />
    </form>
  );
}
