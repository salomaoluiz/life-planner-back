import {
  SettlementDirection,
  SettlementLinkFacts,
  SettlementLinkRefusal,
} from '@finance/domain/entity/SettlementRow';
import { checkSettlementLink } from '@finance/domain/service/SettlementLinkRules';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const facts: SettlementLinkFacts = {
  accountId: 'account-id',
  alreadySettlement: false,
  cardRow: false,
  categoryId: 'category-id',
  currency: 'BRL',
  date: '2027-03-22',
  externalLock: false,
  installment: false,
  owner: OwnerType.USER,
  ownerId: 'user-id',
  projected: false,
  series: false,
  split: false,
  stockPurchase: false,
  systemRow: false,
  transfer: false,
  tripId: null,
  type: 'INCOME',
  value: 50000,
};
const base = {
  currency: 'BRL',
  direction: SettlementDirection.IN,
  tripId: 'trip-id',
  writable: true,
};

describe('SettlementLinkRules', () => {
  it('accepts a plain income of the same currency', () => {
    expect(checkSettlementLink({ ...base, facts })).toBeNull();
  });

  it('accepts a row already linked to this trip', () => {
    expect(checkSettlementLink({ ...base, facts: { ...facts, tripId: 'trip-id' } })).toBeNull();
  });

  it.each([
    ['alreadySettlement', SettlementLinkRefusal.ALREADY_SETTLEMENT],
    ['systemRow', SettlementLinkRefusal.SYSTEM_ROW],
    ['externalLock', SettlementLinkRefusal.INVESTMENT_OR_LOCKED],
    ['projected', SettlementLinkRefusal.PROJECTED],
    ['cardRow', SettlementLinkRefusal.PROJECTED],
    ['installment', SettlementLinkRefusal.INSTALLMENT],
    ['series', SettlementLinkRefusal.SERIES],
    ['split', SettlementLinkRefusal.SPLIT],
    ['transfer', SettlementLinkRefusal.TRANSFER],
    ['stockPurchase', SettlementLinkRefusal.STOCK_PURCHASE],
  ] as const)('refuses a row with %s', (field, refusal) => {
    expect(checkSettlementLink({ ...base, facts: { ...facts, [field]: true } })).toBe(refusal);
  });

  it('refuses a row linked to another trip', () => {
    expect(checkSettlementLink({ ...base, facts: { ...facts, tripId: 'other-trip' } })).toBe(
      SettlementLinkRefusal.OTHER_TRIP,
    );
  });

  it('refuses the wrong direction and the wrong currency', () => {
    expect(checkSettlementLink({ ...base, facts: { ...facts, type: 'EXPENSE' } })).toBe(
      SettlementLinkRefusal.DIRECTION,
    );
    expect(checkSettlementLink({ ...base, currency: 'USD', facts })).toBe(
      SettlementLinkRefusal.CURRENCY,
    );
  });

  it('refuses a row the user cannot write', () => {
    expect(checkSettlementLink({ ...base, facts, writable: false })).toBe(
      SettlementLinkRefusal.OWNER_NOT_ALLOWED,
    );
  });
});
