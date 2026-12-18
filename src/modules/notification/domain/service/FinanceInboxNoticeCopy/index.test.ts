import { NotificationItemInput } from '@notification/domain/entity/NotificationItem';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { financeInboxLine, isLastDayOfMonth, reinvestmentLine } from './index';

function item(overrides: Partial<NotificationItemInput['snapshot']> = {}): NotificationItemInput {
  return {
    dueDate: '2026-12-31',
    module: 'FINANCE',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    route: '/financial/inbox',
    snapshot: { count: 3, description: 'To record', ...overrides },
    sourceId: 'USER:user-1',
    state: 'DUE_TODAY',
    type: 'FINANCE_INBOX',
  };
}

describe('isLastDayOfMonth', () => {
  it('SHOULD recognize the last day of every month AND reject the others', () => {
    expect(isLastDayOfMonth('2026-12-31')).toBe(true);
    expect(isLastDayOfMonth('2026-02-28')).toBe(true);
    expect(isLastDayOfMonth('2024-02-29')).toBe(true);
    expect(isLastDayOfMonth('2026-12-30')).toBe(false);
    expect(isLastDayOfMonth('not-a-date')).toBe(false);
  });
});

describe('reinvestmentLine', () => {
  it('SHOULD name the short month AND format whole reais in both locales', () => {
    expect(reinvestmentLine('en-US', '2026-12', 30000)).toBe('Reinvestment Dec: R$ 300');
    expect(reinvestmentLine('pt-BR', '2026-12', 30000)).toBe('Reinvestimento de dez: R$ 300');
  });

  it('SHOULD show cents AND thousands in the locale format', () => {
    expect(reinvestmentLine('en-US', '2027-01', 130050)).toBe('Reinvestment Jan: R$ 1,300.50');
    expect(reinvestmentLine('pt-BR', '2027-01', 130050)).toBe('Reinvestimento de jan: R$ 1.300,50');
  });
});

describe('financeInboxLine', () => {
  it('SHOULD sum the open item counts of every owner in both locales', () => {
    expect(financeInboxLine([item({ count: 2 }), item({ count: 3 })], 'en-US')).toBe(
      '5 items to record',
    );
    expect(financeInboxLine([item({ count: 3 })], 'pt-BR')).toBe('3 itens para lançar');
  });

  it('SHOULD name the reinvestment WHEN an item carries the last-day amount', () => {
    const items = [
      item({ count: 1, reinvestmentCents: 30000, reinvestmentMonth: '2026-12' }),
      { ...item({ count: 2 }), owner: OwnerType.FAMILY, ownerId: 'family-1' },
    ];

    expect(financeInboxLine(items, 'pt-BR')).toBe('Reinvestimento de dez: R$ 300');
    expect(financeInboxLine(items, 'en-US')).toBe('Reinvestment Dec: R$ 300');
  });
});
