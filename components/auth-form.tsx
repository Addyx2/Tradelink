"use client";

import type { ReactNode } from "react";
import { useServerForm } from "@/components/use-server-form";

export interface AuthFormState {
  error?: string;
}

export const inputClassName = "mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950";

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
    >
      {pending ? "Please wait" : children}
    </button>
  );
}

/** A form whose server action returns an error message to show, or redirects. */
export function AuthForm({
  action,
  submitLabel,
  children,
}: {
  action: (state: AuthFormState, formData: FormData) => Promise<AuthFormState>;
  submitLabel: string;
  children: ReactNode;
}) {
  const { state, pending, formProps } = useServerForm(action, {});

  return (
    <form {...formProps} className="card space-y-4 p-6">
      {children}
      {state.error ? <p role="alert" className="text-sm text-rose-700">{state.error}</p> : null}
      <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
    </form>
  );
}

export function Field({ label, hint, ...input }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input {...input} className={inputClassName} />
      {hint ? <span className="mt-1 block text-xs font-normal text-slate-500">{hint}</span> : null}
    </label>
  );
}
