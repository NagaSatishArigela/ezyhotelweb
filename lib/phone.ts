/**
 * Indian mobile numbers for sign-in. The server takes ten digits starting
 * with 6 to 9; guests type them with spaces, a +91 or a leading 0.
 */

/** Ten digits for the server, or null when it isn't an Indian mobile number. */
export function normalisePhone(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** "+91 98480 12345" for a ten-digit number. */
export function formatPhone(phone: string): string {
  return /^\d{10}$/.test(phone) ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : phone;
}

/** Six digits from whatever was typed or pasted, or null. */
export function normaliseCode(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}

/** The name the website shows for a signed-in guest. */
export function guestDisplayName(user: { name?: string | null; email?: string | null; phone?: string | null }): string {
  return user.name?.trim() || user.email?.split("@")[0] || (user.phone ? formatPhone(user.phone) : "Guest");
}
