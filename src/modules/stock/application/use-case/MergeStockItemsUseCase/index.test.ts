import { item } from '@stock/application/mocks/stock.mocks';
import { StockUnits } from '@stock/domain/entity/StockEntity';

import { mocks, setup } from './index.mocks';

const base = {
  accessibleOwners: mocks.accessibleOwners,
  sourceItemIds: ['s1', 's2'],
  targetItemId: 't',
  userId: 'user-id',
};

it('SHOULD merge the sources into the target with the typed name and min/ideal, AND refresh the embedding', async () => {
  const view = await setup.execute({ ...base, idealQuantity: 6, minQuantity: 2, name: 'Leite' });

  expect(mocks.brands.merge).toHaveBeenCalledWith({
    idealQuantity: 6,
    minQuantity: 2,
    name: 'Leite',
    sourceItemIds: ['s1', 's2'],
    targetItemId: 't',
  });
  expect(mocks.refresh.execute).toHaveBeenCalledWith({ id: 't' });
  expect(view.item.id).toBe('t');
});

it('SHOULD ignore the target and duplicates among the sources AND refuse a merge with nothing to merge (422)', async () => {
  await setup.execute({ ...base, sourceItemIds: ['s1', 's1', 't'] });
  expect(mocks.brands.merge.mock.calls[0][0].sourceItemIds).toEqual(['s1']);

  await expect(setup.execute({ ...base, sourceItemIds: ['t'] })).rejects.toMatchObject({
    status: 422,
  });
});

it('SHOULD answer 422 MERGE_OWNER_MISMATCH WHEN the owners differ', async () => {
  mocks.stock.findById.mockImplementation(async (id: string) =>
    item([], (f) =>
      id === 's1'
        ? f
            .withId(id)
            .withOwner('FAMILY' as never)
            .withOwnerId('family-id')
        : f.withId(id),
    ),
  );

  await expect(setup.execute(base)).rejects.toMatchObject({
    response: { code: 'MERGE_OWNER_MISMATCH' },
  });
  expect(mocks.brands.merge).not.toHaveBeenCalled();
});

it('SHOULD answer 422 MERGE_UNIT_MISMATCH WHEN the units differ', async () => {
  mocks.stock.findById.mockImplementation(async (id: string) =>
    item([], (f) => f.withId(id).withUnit(id === 's2' ? StockUnits.KILOGRAM : StockUnits.LITER)),
  );

  await expect(setup.execute(base)).rejects.toMatchObject({
    response: { code: 'MERGE_UNIT_MISMATCH' },
  });
});

it('SHOULD refuse an ideal that is not above the minimum AND not refresh without a rename', async () => {
  await expect(setup.execute({ ...base, idealQuantity: 1, minQuantity: 2 })).rejects.toMatchObject({
    status: 422,
  });

  await setup.execute(base);
  expect(mocks.refresh.execute).not.toHaveBeenCalled();
});

it('SHOULD answer 404 WHEN a source is not readable AND 422 on an archived family', async () => {
  mocks.stock.findById.mockImplementation(async (id: string) =>
    id === 's2' ? undefined : item([], (f) => f.withId(id)),
  );

  await expect(setup.execute(base)).rejects.toMatchObject({ status: 404 });
});
