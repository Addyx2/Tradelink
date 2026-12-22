"use client";

import { startTransition, useActionState, type FormEvent } from "react";

/**
 * Connects a form to a server action. React 19 clears a form after its action
 * runs, even when the action returns an error, so submitting is handled here to
 * keep what the person typed. The `action` still works before JavaScript loads.
 */
export function useServerForm<State>(
  action: (state: Awaited<State>, form: FormData) => Promise<State>,
  initialState: Awaited<State>,
) {
  const [state, formAction, pending] = useActionState(action, initialState);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    startTransition(() => formAction(form));
  }

  return { state, pending, formProps: { action: formAction, onSubmit } };
}
