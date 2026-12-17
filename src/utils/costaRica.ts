/** Formats a Costa Rican cédula as "9-9999-9999", whatever separators it came with. */
export function formatCedula(id: string): string {
  const digits = id.replace(/\D/g, '');
  // Never include the value: it would end up in logs and reports.
  if (digits.length !== 9) {
    throw new Error(`A cédula needs 9 digits (9-9999-9999), got ${String(digits.length)}.`);
  }
  return `${digits.slice(0, 1)}-${digits.slice(1, 5)}-${digits.slice(5)}`;
}

/** Returns the 8 local digits of a Costa Rican phone, dropping a +506 prefix if there is one. */
export function localPhone(phone: string): string {
  const match = /^(?:00)?(?:506)?(\d{8})$/.exec(phone.replace(/\D/g, ''));
  if (!match?.[1]) throw new Error('A Costa Rican phone needs 8 digits, optionally after +506.');
  return match[1];
}
