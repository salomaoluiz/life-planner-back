import { FinanceInboxKind } from '@finance/domain/enum';

import {
  inboxDedupKey,
  inboxExternalErrorMessage,
  isCalendarDate,
  isInboxDateAllowed,
} from './index';

describe('isCalendarDate', () => {
  it('SHOULD accept a real calendar day AND reject impossible formats', () => {
    expect(isCalendarDate('2026-12-17')).toBe(true);
    expect(isCalendarDate('2026-02-30')).toBe(false);
    expect(isCalendarDate('2026-12-17T00:00:00Z')).toBe(false);
  });
});

describe('isInboxDateAllowed', () => {
  const today = '2026-12-17';

  it('SHOULD accept today and dates up to 1 calendar year away', () => {
    expect(isInboxDateAllowed('2026-12-17', today)).toBe(true);
    expect(isInboxDateAllowed('2026-12-18', today)).toBe(true);
    expect(isInboxDateAllowed('2025-12-17', today)).toBe(true);
    expect(isInboxDateAllowed('2027-12-17', today)).toBe(true);
  });

  it('SHOULD reject dates beyond 1 year AND invalid dates', () => {
    expect(isInboxDateAllowed('2027-12-18', today)).toBe(false);
    expect(isInboxDateAllowed('2025-12-16', today)).toBe(false);
    expect(isInboxDateAllowed('2026-02-30', today)).toBe(false);
    expect(isInboxDateAllowed('not-a-date', today)).toBe(false);
    expect(isInboxDateAllowed('2026-12-17', 'bad')).toBe(false);
  });

  it('SHOULD handle leap day boundaries', () => {
    expect(isInboxDateAllowed('2025-02-28', '2024-02-29')).toBe(true);
    expect(isInboxDateAllowed('2025-03-01', '2024-02-29')).toBe(false);
  });
});

describe('inboxExternalErrorMessage', () => {
  it('SHOULD answer a readable one-line message in both locales', () => {
    expect(inboxExternalErrorMessage('pt-BR', 'AMOUNT_INVALID')).toBe('Valor inválido');
    expect(inboxExternalErrorMessage('en-US', 'AMOUNT_INVALID')).toBe('Invalid amount');
    expect(inboxExternalErrorMessage('pt-BR', 'INBOX_FULL')).toContain('500');
    expect(inboxExternalErrorMessage('en-US', 'OWNER_ARCHIVED')).toBe('Family is archived');
  });
});

describe('inboxDedupKey', () => {
  it('SHOULD hash the token, normalized description, amount, date and kind', () => {
    const base = {
      amount: 1234,
      date: '2026-12-16',
      description: 'Padaria',
      kind: FinanceInboxKind.EXPENSE,
      tokenId: 'token-1',
    };

    expect(inboxDedupKey(base)).toHaveLength(64);
    expect(inboxDedupKey({ ...base, description: '  PADARIA ' })).toBe(inboxDedupKey(base));
    expect(inboxDedupKey({ ...base, amount: 1235 })).not.toBe(inboxDedupKey(base));
    expect(inboxDedupKey({ ...base, date: '2026-12-17' })).not.toBe(inboxDedupKey(base));
    expect(inboxDedupKey({ ...base, kind: FinanceInboxKind.INCOME })).not.toBe(inboxDedupKey(base));
    expect(inboxDedupKey({ ...base, tokenId: 'token-2' })).not.toBe(inboxDedupKey(base));
  });
});
