import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

function Labelled({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-700">{label}{required ? "" : <span className="font-normal text-slate-500"> (optional)</span>}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

type Shared = { label: string; name: string; hint?: string };

export function Field({ label, hint, ...props }: Shared & InputHTMLAttributes<HTMLInputElement>) {
  return <Labelled label={label} hint={hint} required={props.required}><input {...props} className="field" /></Labelled>;
}

export function TextArea({ label, hint, ...props }: Shared & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <Labelled label={label} hint={hint} required={props.required}><textarea rows={3} {...props} className="field" /></Labelled>;
}

export function Select({ label, hint, options, ...props }: Shared & { options: Array<[value: string, label: string]> } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Labelled label={label} hint={hint} required={props.required}>
      <select {...props} className="field">
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </Labelled>
  );
}

export function sentence(value: string) {
  const text = value.toLowerCase().replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function enumOptions(values: Record<string, string>): Array<[string, string]> {
  return Object.values(values).map((value) => [value, sentence(value)]);
}

/** Value for a date input. */
export function day(value: Date | null | undefined) {
  return value ? value.toISOString().slice(0, 10) : "";
}

/** Date and time for reading, in UTC like the rest of the app. */
export function moment(value: Date) {
  return `${value.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}
