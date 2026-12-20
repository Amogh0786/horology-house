export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith("0") && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    return `+91${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return `+91${digits.slice(2)}`;
  }
  throw new Error("Enter a valid 10-digit Indian mobile number.");
}

export function maskPhoneNumber(normalizedPhone: string): string {
  const digits = normalizedPhone.replace(/\D/g, "");
  const last4 = digits.slice(-4);
  return `+91 ••••••${last4}`;
}
