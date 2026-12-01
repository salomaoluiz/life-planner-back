import { nextLot } from './index';

function day(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

it('SHOULD return null WHEN there is no stock', () => {
  expect(nextLot([{ brandId: 'a', id: 'l1', quantity: 0 }])).toBeNull();
});

it('SHOULD pick the open lot first, whatever the brand', () => {
  const lots = [
    { brandId: 'a', expirationDate: day('2026-12-01'), id: 'l1', quantity: 1 },
    {
      brandId: 'b',
      expirationDate: day('2026-12-20'),
      id: 'l2',
      openedAt: day('2026-11-30'),
      quantity: 1,
    },
  ];

  expect(nextLot(lots)).toMatchObject({ brandId: 'b', lotId: 'l2' });
});

it('SHOULD pick the lot that expires first among closed lots of different brands', () => {
  const lots = [
    { brandId: 'a', expirationDate: day('2026-12-20'), id: 'l1', quantity: 3 },
    { brandId: 'b', expirationDate: day('2026-12-05'), id: 'l2', quantity: 1 },
  ];

  expect(nextLot(lots)).toEqual({
    brandId: 'b',
    expirationDate: day('2026-12-05'),
    lotId: 'l2',
    openedAt: undefined,
  });
});
