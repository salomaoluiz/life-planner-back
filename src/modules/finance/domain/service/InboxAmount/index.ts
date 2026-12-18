// Spec 165 FR 25: loose money parsing for the external inbox endpoint.
export const INBOX_AMOUNT_MAX_CENTS = 10_000_000_000;

const R_CURRENCY_PREFIX = /^r\$\s*/i;
const DIGITS_ONLY = /^\d+$/;
const FRACTION = /^\d{1,2}$/;
const LEADING_GROUP = /^[1-9]\d{0,2}$/;
const GROUP_OF_THREE = /^\d{3}$/;

function centsFromNumber(value: number): null | number {
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }

  const scaled = value * 100;
  const cents = Math.round(scaled);

  // More than two decimal places is not an amount.
  if (Math.abs(scaled - cents) > 1e-6) {
    return null;
  }

  return cents > 0 && cents <= INBOX_AMOUNT_MAX_CENTS ? cents : null;
}
function centsFromParts(wholeDigits: string, fractionDigits: string): null | number {
  const whole = Number(wholeDigits);

  if (!Number.isSafeInteger(whole)) {
    return null;
  }

  const cents = whole * 100 + Number(fractionDigits.padEnd(2, '0'));

  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > INBOX_AMOUNT_MAX_CENTS) {
    return null;
  }

  return cents;
}
function isGroupedDigits(value: string, separator: string): boolean {
  const groups = value.split(separator);

  if (groups.length < 2 || !LEADING_GROUP.test(groups[0])) {
    return false;
  }

  return groups.slice(1).every((group) => GROUP_OF_THREE.test(group));
}
function parseGrouped(
  cleaned: string,
  groupSeparator: string,
  decimalSeparator: string,
): null | number {
  const parts = cleaned.split(decimalSeparator);

  if (parts.length !== 2) {
    return null;
  }

  const [whole, fraction] = parts;

  if (!isGroupedDigits(whole, groupSeparator) || !FRACTION.test(fraction)) {
    return null;
  }

  return centsFromParts(whole.split(groupSeparator).join(''), fraction);
}
// Accepts `12.34`, `12,34`, `R$ 12,34`, `R$12.34`, `1.234,56` and dot-grouped integers (`1.234` = 1234 reais); returns
// integer cents, or null when the value is not a positive amount within the limit.
export function parseLooseAmount(input: number | string): null | number {
  if (typeof input === 'number') {
    return centsFromNumber(input);
  }

  const cleaned = input.trim().replace(R_CURRENCY_PREFIX, '').trim();

  if (!cleaned || /[-+\s]/.test(cleaned)) {
    return null;
  }

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  if (lastComma >= 0 && lastDot >= 0) {
    return lastComma > lastDot ? parseGrouped(cleaned, '.', ',') : parseGrouped(cleaned, ',', '.');
  }

  if (lastComma >= 0) {
    return parseSimpleDecimal(cleaned, ',');
  }

  if (lastDot >= 0) {
    const parts = cleaned.split('.');

    if (parts.length > 2) {
      return isGroupedDigits(cleaned, '.') ? centsFromParts(cleaned.split('.').join(''), '') : null;
    }

    const [whole, fraction] = parts;

    if (!DIGITS_ONLY.test(whole) || !DIGITS_ONLY.test(fraction)) {
      return null;
    }

    if (FRACTION.test(fraction)) {
      return centsFromParts(whole, fraction);
    }

    // `1.234` is a valid dot-grouped integer, not a three-decimal amount.
    if (GROUP_OF_THREE.test(fraction) && LEADING_GROUP.test(whole)) {
      return centsFromParts(whole + fraction, '');
    }

    return null;
  }

  if (!DIGITS_ONLY.test(cleaned)) {
    return null;
  }

  return centsFromParts(cleaned, '');
}

function parseSimpleDecimal(cleaned: string, decimalSeparator: string): null | number {
  const parts = cleaned.split(decimalSeparator);

  if (parts.length !== 2) {
    return null;
  }

  const [whole, fraction] = parts;

  if (!DIGITS_ONLY.test(whole) || !FRACTION.test(fraction)) {
    return null;
  }

  return centsFromParts(whole, fraction);
}
