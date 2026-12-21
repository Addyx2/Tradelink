/** Reads a text field from a submitted form, trimmed. Missing or file values become "". */
export function getText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Reads a password exactly as typed. */
export function getPassword(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export function isEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Only allows paths on this site, so a sign-in link cannot send people elsewhere. */
export function getSafeRedirectPath(value: string | undefined): string {
  if (!value?.startsWith("/")) {
    return "/";
  }

  const base = "http://tradelink.invalid";
  const url = URL.canParse(value, base) ? new URL(value, base) : null;
  return url?.origin === base ? `${url.pathname}${url.search}`.replace(/^\/+/, "/") : "/";
}
