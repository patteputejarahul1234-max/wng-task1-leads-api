export interface NormalizedPhone {
  raw: string;
  e164: string;
  national10: string;
}

/**
 * Normalizes a Canadian phone number (NANP +1) into E.164 format (+1NXXNXXXXXX).
 * Returns null if the input is not a valid 10-digit or 11-digit (leading 1) NANP number.
 */
export function normalizeCanadianPhone(input: string): NormalizedPhone | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  // Reject letters or extensions
  if (/[a-zA-Z]/.test(trimmed)) {
    return null;
  }

  const digitsOnly = trimmed.replace(/\D/g, '');

  let national10: string;
  if (digitsOnly.length === 10) {
    national10 = digitsOnly;
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith('1')) {
    national10 = digitsOnly.slice(1);
  } else {
    return null;
  }

  // NANP rules: area code (NPA) and exchange code (NXX) first digit must be 2-9
  const areaCodeFirst = national10[0];
  const exchangeFirst = national10[3];
  if (
    areaCodeFirst < '2' ||
    areaCodeFirst > '9' ||
    exchangeFirst < '2' ||
    exchangeFirst > '9'
  ) {
    return null;
  }

  return {
    raw: trimmed,
    e164: `+1${national10}`,
    national10,
  };
}