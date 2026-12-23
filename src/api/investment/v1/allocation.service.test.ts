import { setup, spies } from './allocation.service.mocks';

const owners = [
  { owner: 'USER', ownerId: 'user-1' },
  { archived: true, owner: 'FAMILY', ownerId: 'family-1' },
];
const quotes = { asOf: new Date('2026-12-02T14:05:00Z'), stale: false };

it('SHOULD read for the caller AND every family, with the quote instant as text', async () => {
  spies.get.mockResolvedValue({ classes: [], quotes });

  expect(await setup.get('user-1', { ownerId: 'user-1' })).toEqual({
    classes: [],
    quotes: { asOf: '2026-12-02T14:05:00.000Z', stale: false },
  });
  expect(spies.get).toHaveBeenCalledWith({ accessibleOwners: owners, ownerId: 'user-1' });
});

it('SHOULD keep a missing quote instant null', async () => {
  spies.get.mockResolvedValue({ quotes: { asOf: null, stale: false } });

  expect((await setup.get('user-1', { ownerId: 'user-1' })).quotes.asOf).toBeNull();
});

it('SHOULD save the targets THEN answer the allocation', async () => {
  spies.get.mockResolvedValue({ quotes });

  await setup.setTargets('user-1', { ownerId: 'user-1', targets: [] });

  expect(spies.setTargets).toHaveBeenCalledWith({
    accessibleOwners: owners,
    ownerId: 'user-1',
    targets: [],
  });
  expect(spies.setTargets.mock.invocationCallOrder[0]).toBeLessThan(
    spies.get.mock.invocationCallOrder[0] as number,
  );
});

it('SHOULD save the settings AND simulate with the same owners', async () => {
  spies.setSettings.mockResolvedValue({
    maxAssetPortfolioBp: 1000,
    maxAssets: 2,
    minBlockCents: 0,
  });
  spies.simulate.mockResolvedValue({ blocks: [], quotes });

  expect(
    await setup.setSettings('user-1', { maxAssets: 2, minBlockCents: 0, ownerId: 'x' }),
  ).toEqual({
    maxAssetPortfolioBp: 1000,
    maxAssets: 2,
    minBlockCents: 0,
  });
  expect((await setup.simulate('user-1', { amountCents: 100, ownerId: 'x' })).quotes.asOf).toBe(
    '2026-12-02T14:05:00.000Z',
  );
  expect(spies.simulate).toHaveBeenCalledWith({
    accessibleOwners: owners,
    amountCents: 100,
    ownerId: 'x',
  });
});
