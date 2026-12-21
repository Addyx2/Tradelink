import { WorkflowError } from "@/lib/workflow/errors";

const MAX_TEXT = 2000;

export function optionalText(form: FormData, name: string, label: string, max = MAX_TEXT): string | null {
  const raw = form.get(name);
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value.length > max) {
    throw new WorkflowError(`${label} is too long (maximum ${max} characters).`);
  }
  return value || null;
}

export function text(form: FormData, name: string, label: string, max = MAX_TEXT): string {
  const value = optionalText(form, name, label, max);
  if (!value) {
    throw new WorkflowError(`${label} is required.`);
  }
  return value;
}

export function optionalNumber(
  form: FormData,
  name: string,
  label: string,
  { min = 0, max = Number.MAX_SAFE_INTEGER }: { min?: number; max?: number } = {},
): number | null {
  const value = optionalText(form, name, label);
  if (value === null) {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new WorkflowError(`${label} must be a number of at least ${min}${max === Number.MAX_SAFE_INTEGER ? "" : ` and at most ${max}`}.`);
  }
  return parsed;
}

export function optionalDate(form: FormData, name: string, label: string): Date | null {
  const value = optionalText(form, name, label);
  if (value === null) {
    return null;
  }
  // Date and datetime-local inputs carry no zone. Tradelink shows UTC everywhere, so read them as UTC.
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?$/.exec(value);
  const parsed = match ? new Date(`${match[1]}T${match[2] ?? "00:00"}:00.000Z`) : null;
  if (!match || !parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== match[1]) {
    throw new WorkflowError(`${label} is not a valid date.`);
  }
  return parsed;
}

export function date(form: FormData, name: string, label: string): Date {
  const value = optionalDate(form, name, label);
  if (!value) {
    throw new WorkflowError(`${label} is required.`);
  }
  return value;
}

export function optionalChoice<T extends string>(form: FormData, name: string, label: string, choices: Record<string, T>): T | null {
  const value = optionalText(form, name, label);
  if (value === null) {
    return null;
  }
  const match = Object.values(choices).find((choice) => choice === value);
  if (!match) {
    throw new WorkflowError(`${label} is not one of the available options.`);
  }
  return match;
}

export function choice<T extends string>(form: FormData, name: string, label: string, choices: Record<string, T>): T {
  const value = optionalChoice(form, name, label, choices);
  if (!value) {
    throw new WorkflowError(`${label} is required.`);
  }
  return value;
}

/** Yes / no / not yet checked. */
export function optionalBoolean(form: FormData, name: string): boolean | null {
  const value = form.get(name);
  return value === "yes" ? true : value === "no" ? false : null;
}

export function list(form: FormData, name: string): string[] {
  return [...new Set(form.getAll(name).filter((value): value is string => typeof value === "string" && value !== ""))];
}

export function countryCode(form: FormData, name: string, label: string): string {
  const value = text(form, name, label).toUpperCase();
  if (!/^[A-Z]{2}$/.test(value)) {
    throw new WorkflowError(`${label} must be a two-letter country code, such as GH.`);
  }
  return value;
}
