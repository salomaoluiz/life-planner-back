import { mocks, setup } from './index.mocks';

function day(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}
function point(brandId: string, marketId: string, date: string, unitPriceCents: number) {
  return {
    brandId,
    date: day(date),
    marketId,
    marketName: `Mercado ${marketId}`,
    unitPriceCents,
  };
}

it('SHOULD group the prices per active brand and market, flag the cheapest AND read twice only', async () => {
  mocks.brands.findPricePoints.mockResolvedValue([
    point('b1', 'm1', '2026-10-01', 450),
    point('b1', 'm1', '2026-11-20', 429),
    point('b1', 'm2', '2026-11-10', 440),
    point('b2', 'm1', '2026-11-22', 499),
  ]);
  mocks.brands.findLastPurchaseDates.mockResolvedValue(new Map([['b1', day('2026-11-20')]]));

  const result = await setup.execute({
    accessibleOwners: mocks.accessibleOwners,
    itemId: 'item',
    today: '2026-12-01',
  });

  expect(mocks.brands.findPricePoints).toHaveBeenCalledTimes(1);
  expect(mocks.brands.findPricePoints.mock.calls[0][1]).toEqual(day('2026-06-01'));
  expect(result.brands.map((entry) => [entry.brandId, entry.cheapest])).toEqual([
    ['b1', true],
    ['b2', false],
  ]);
  expect(result.brands[0].markets.map((market) => market.marketId)).toEqual(['m1', 'm2']);
  expect(result.brands[0].markets[0].latest.unitPriceCents).toBe(429);
  expect(result.brands[0].lastPurchaseDate).toEqual(day('2026-11-20'));
  expect(result.brands[0].series).toHaveLength(3);
});

it('SHOULD keep at most 3 markets, the most recent first', async () => {
  mocks.brands.findPricePoints.mockResolvedValue(
    ['m1', 'm2', 'm3', 'm4'].map((market, index) =>
      point('b1', market, `2026-11-0${index + 1}`, 400 + index),
    ),
  );

  const result = await setup.execute({
    accessibleOwners: mocks.accessibleOwners,
    itemId: 'item',
    today: '2026-12-01',
  });

  expect(result.brands[0].markets.map((market) => market.marketId)).toEqual(['m4', 'm3', 'm2']);
});

it('SHOULD answer an empty list per brand WHEN there is no history', async () => {
  const result = await setup.execute({ accessibleOwners: mocks.accessibleOwners, itemId: 'item' });

  expect(result.brands).toMatchObject([
    { cheapest: false, markets: [], series: [] },
    { cheapest: false, markets: [], series: [] },
  ]);
});
