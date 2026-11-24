/**
 * Normalises a phone number to E.164. Numbers without a country code are treated as Indian.
 * Accepts the forms people and address books use: "98765 43210", "098765-43210",
 * "919876543210", "+91 98765 43210", "+44 7700 900123". Returns null if it isn't valid.
 */
export function toE164(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed.startsWith('+')) {
    const digits = trimmed.slice(1).replace(/\D/g, '');
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }
  let digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('00')) return toE164(`+${digits.slice(2)}`);
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  digits = digits.replace(/^0/, '');
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** "+919876543210" -> "+91 98765 43210" for display. */
export function formatPhone(e164: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(e164);
  return m ? `+91 ${m[1]} ${m[2]}` : e164;
}
