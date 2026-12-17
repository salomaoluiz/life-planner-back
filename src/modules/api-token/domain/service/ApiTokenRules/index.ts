import { generateToken, hashToken } from '@shared/infra/token';

export const API_TOKEN_VALUE_PREFIX = 'lpt_';
export const API_TOKEN_PREFIX_LENGTH = 4;
export const API_TOKEN_EXPIRY_DAYS = 90;

// Alphabetical unions (perfectionist).
export type ApiTokenExpiryChoice = 'DAYS_90' | 'NEVER' | 'YEAR_1';
export type ApiTokenState = 'ACTIVE' | 'EXPIRED' | 'NO_ACCESS' | 'REVOKED';
export interface ApiTokenStateFacts {
  expiresAt: Date | null;
  hasAccess: boolean;
  revokedAt: Date | null;
}

// FR 19: `lpt_` + 43 base64url characters (32 random bytes), returned once at creation.
export function generateTokenValue(): string {
  return `${API_TOKEN_VALUE_PREFIX}${generateToken()}`;
}

// FR 18: only the SHA-256 hex digest of the whole value is stored.
export function hashTokenValue(value: string): string {
  return hashToken(value);
}

// FR 18/22: first 4 characters after `lpt_`, the only part shown in the list.
export function prefixOf(value: string): string {
  const raw = value.startsWith(API_TOKEN_VALUE_PREFIX)
    ? value.slice(API_TOKEN_VALUE_PREFIX.length)
    : value;

  return raw.slice(0, API_TOKEN_PREFIX_LENGTH);
}

// FR 18: never, 90 days or 1 calendar year (UTC) from now.
export function expiryFor(choice: ApiTokenExpiryChoice, now: Date): Date | null {
  if (choice === 'NEVER') {
    return null;
  }

  if (choice === 'DAYS_90') {
    return new Date(now.getTime() + API_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
  }

  const expiry = new Date(now.getTime());
  expiry.setUTCFullYear(expiry.getUTCFullYear() + 1);

  return expiry;
}

// FR 22 precedence: REVOKED > EXPIRED > NO_ACCESS > ACTIVE.
export function stateOf(facts: ApiTokenStateFacts, now: Date): ApiTokenState {
  if (facts.revokedAt) {
    return 'REVOKED';
  }

  if (facts.expiresAt && facts.expiresAt.getTime() <= now.getTime()) {
    return 'EXPIRED';
  }

  if (!facts.hasAccess) {
    return 'NO_ACCESS';
  }

  return 'ACTIVE';
}
