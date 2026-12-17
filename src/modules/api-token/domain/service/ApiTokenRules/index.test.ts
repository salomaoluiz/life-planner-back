import { mocks, setup } from './index.mocks';

describe('generateTokenValue', () => {
  it('SHOULD return lpt_ plus 43 base64url characters', () => {
    const value = setup.generateTokenValue();

    expect(value).toMatch(mocks.tokenRegex);
    expect(value).toHaveLength(47);
    expect(value.startsWith('lpt_')).toBe(true);
  });

  it('SHOULD NOT repeat WHEN called many times', () => {
    const values = new Set(Array.from({ length: 100 }, () => setup.generateTokenValue()));

    expect(values.size).toBe(100);
  });
});

describe('hashTokenValue', () => {
  it('SHOULD return the SHA-256 hex digest of the whole value', () => {
    expect(setup.hashTokenValue('abc')).toBe(mocks.abcHash);
  });

  it('SHOULD be deterministic AND never contain the raw token', () => {
    const value = setup.generateTokenValue();

    expect(setup.hashTokenValue(value)).toBe(setup.hashTokenValue(value));
    expect(setup.hashTokenValue(value)).toHaveLength(64);
    expect(setup.hashTokenValue(value)).not.toContain(value);
  });
});

describe('prefixOf', () => {
  it('SHOULD return the first 4 characters after lpt_', () => {
    expect(setup.prefixOf('lpt_Ab12Cd34')).toBe('Ab12');
    expect(setup.prefixOf('Ab12Cd34')).toBe('Ab12');
    expect(setup.prefixOf('lpt_ab')).toBe('ab');
    expect(setup.prefixOf(setup.generateTokenValue())).toHaveLength(4);
  });
});

describe('expiryFor', () => {
  it('SHOULD return null for NEVER', () => {
    expect(setup.expiryFor('NEVER', mocks.now)).toBeNull();
  });

  it('SHOULD add 90 days for DAYS_90', () => {
    expect(setup.expiryFor('DAYS_90', mocks.now)?.toISOString()).toBe('2027-03-17T12:00:00.000Z');
  });

  it('SHOULD add one calendar year for YEAR_1', () => {
    expect(setup.expiryFor('YEAR_1', mocks.now)?.toISOString()).toBe('2027-12-17T12:00:00.000Z');
    expect(setup.expiryFor('YEAR_1', new Date('2024-02-29T12:00:00.000Z'))?.toISOString()).toBe(
      '2025-03-01T12:00:00.000Z',
    );
  });

  it('SHOULD not mutate the given date', () => {
    const now = new Date(mocks.now);

    setup.expiryFor('YEAR_1', now);
    expect(now.toISOString()).toBe(mocks.now.toISOString());
  });
});

describe('stateOf', () => {
  const now = mocks.now;
  const past = new Date('2026-12-01T00:00:00.000Z');
  const future = new Date('2027-01-01T00:00:00.000Z');

  it('SHOULD be ACTIVE without revocation, expiry or access problems', () => {
    expect(setup.stateOf({ expiresAt: null, hasAccess: true, revokedAt: null }, now)).toBe(
      'ACTIVE',
    );
    expect(setup.stateOf({ expiresAt: future, hasAccess: true, revokedAt: null }, now)).toBe(
      'ACTIVE',
    );
  });

  it('SHOULD be EXPIRED at or after expiresAt', () => {
    expect(setup.stateOf({ expiresAt: past, hasAccess: true, revokedAt: null }, now)).toBe(
      'EXPIRED',
    );
    expect(setup.stateOf({ expiresAt: now, hasAccess: true, revokedAt: null }, now)).toBe(
      'EXPIRED',
    );
  });

  it('SHOULD be NO_ACCESS when there is no access', () => {
    expect(setup.stateOf({ expiresAt: null, hasAccess: false, revokedAt: null }, now)).toBe(
      'NO_ACCESS',
    );
  });

  it('SHOULD apply the precedence REVOKED > EXPIRED > NO_ACCESS > ACTIVE', () => {
    expect(setup.stateOf({ expiresAt: past, hasAccess: false, revokedAt: now }, now)).toBe(
      'REVOKED',
    );
    expect(setup.stateOf({ expiresAt: future, hasAccess: false, revokedAt: past }, now)).toBe(
      'REVOKED',
    );
    expect(setup.stateOf({ expiresAt: past, hasAccess: false, revokedAt: null }, now)).toBe(
      'EXPIRED',
    );
  });
});
