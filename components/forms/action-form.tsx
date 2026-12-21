"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useFormState, useFormStatus } from "react-dom";
import type { ActionState } from "@/app/actions";

function Submit({ label, tone }: { label: string; tone: "primary" | "secondary" | "danger" }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`btn-${tone}`}>
      {pending ? "Saving…" : label}
    </button>
  );
}

export function ActionForm({
  action,
  submitLabel,
  tone = "primary",
  keepValues = false,
  className = "space-y-4",
  children,
}: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  submitLabel: string;
  tone?: "primary" | "secondary" | "danger";
  /** For edit forms, where the saved values should stay on screen. */
  keepValues?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const [state, formAction] = useFormState(action, {});
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.savedAt && !keepValues) {
      form.current?.reset();
    }
  }, [state.savedAt, keepValues]);

  return (
    <form ref={form} action={formAction} className={className}>
      {children}
      {state.error ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{state.error}</p> : null}
      <div className="flex items-center gap-3">
        <Submit label={submitLabel} tone={tone} />
        {state.savedAt ? <span role="status" className="text-sm text-emerald-700">Saved</span> : null}
      </div>
    </form>
  );
}
