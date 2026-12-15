import { UnprocessableEntityException } from '@nestjs/common';

import { TripSettlementFinanceMode, TripSettlementKind } from '@travel/domain/enum';

import { owners, setup, spies, splitSpies, tripFixture } from './index.mocks';

const base = {
  accessibleOwners: owners,
  currency: 'BRL',
  financeMode: TripSettlementFinanceMode.NONE,
  from: 'TRAVELER:tr-2',
  kind: TripSettlementKind.PAYMENT,
  to: 'HOUSEHOLD',
  tripId: 'trip-1',
};

async function codeOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return (error as UnprocessableEntityException).getResponse();
  }

  return null;
}

describe('execute', () => {
  it('SHOULD resolve both sides as people AND tell the household side', async () => {
    const result = await setup.execute(base);

    expect(result.from).toEqual({ household: false, travelerIds: ['tr-2'] });
    expect(result.to).toEqual({ household: true, travelerIds: ['tr-1'] });
    expect(result.household).toBe('TO');
  });

  it('SHOULD tell FROM when the household pays', async () => {
    const result = await setup.execute({ ...base, from: 'HOUSEHOLD', to: 'TRAVELER:tr-2' });

    expect(result.household).toBe('FROM');
  });

  it('SHOULD refuse the same group on both sides', async () => {
    expect(await codeOf(setup.execute({ ...base, to: 'TRAVELER:tr-2' }))).toMatchObject({
      code: 'SETTLEMENT_SAME_GROUP',
    });
  });

  it('SHOULD refuse a group that is not on the trip', async () => {
    expect(await codeOf(setup.execute({ ...base, from: 'TRAVELER:gone' }))).toMatchObject({
      code: 'SETTLEMENT_TRAVELER_INVALID',
    });
  });

  it('SHOULD refuse a trip with the split disabled', async () => {
    splitSpies.findSettings.mockResolvedValue({ defaultRule: 'NONE', enabled: false });

    expect(await codeOf(setup.execute(base))).toMatchObject({ code: 'SPLIT_NOT_ENABLED' });
  });

  it('SHOULD refuse Finances for a guest to guest settlement', async () => {
    spies.findById.mockResolvedValue(
      tripFixture({
        travelers: [
          ...tripFixture().travelers,
          { ...tripFixture().travelers[1], id: 'tr-3', name: 'Guest Two' },
        ],
      }),
    );

    expect(
      await codeOf(
        setup.execute({
          ...base,
          financeMode: TripSettlementFinanceMode.CREATE,
          to: 'TRAVELER:tr-3',
        }),
      ),
    ).toMatchObject({ code: 'SETTLEMENT_FINANCE_NOT_ALLOWED' });
  });

  it('SHOULD refuse Finances for a waived settlement', async () => {
    expect(
      await codeOf(
        setup.execute({
          ...base,
          financeMode: TripSettlementFinanceMode.LINK,
          kind: TripSettlementKind.WAIVED,
        }),
      ),
    ).toMatchObject({ code: 'SETTLEMENT_FINANCE_NOT_ALLOWED' });
  });

  it('SHOULD refuse a currency that is neither BRL nor the trip currency', async () => {
    expect(await codeOf(setup.execute({ ...base, currency: 'USD' }))).toMatchObject({
      code: 'SETTLEMENT_CURRENCY_INVALID',
    });
  });

  it('SHOULD accept the trip currency', async () => {
    spies.findById.mockResolvedValue(tripFixture({ currency: 'USD' }));

    await expect(setup.execute({ ...base, currency: 'USD' })).resolves.toBeDefined();
  });
});
