"use client";

import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import type { FormState } from "@/app/actions";

type Props = {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  children: ReactNode;
  hidden?: Record<string, string>;
  className?: string;
  confirm?: string;
};

/** טופס ששומר את הקלט כשיש שגיאה ומציג אותה בצורה נגישה. */
export function ActionForm({ action, children, hidden, className, confirm }: Props) {
  const [state, dispatch, pending] = useActionState(action, {});

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(e.currentTarget, submitter);
    startTransition(() => dispatch(data));
  }

  return (
    <form onSubmit={submit} className={className}>
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <fieldset disabled={pending} className="contents">{children}</fieldset>
      <p role="alert" className={state.error ? "mt-3 rounded-lg bg-lost-soft p-3 font-semibold text-danger" : ""}>
        {state.error}
      </p>
    </form>
  );
}
