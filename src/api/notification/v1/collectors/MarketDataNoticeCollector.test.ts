import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { MarketDataNoticeCollector } from './MarketDataNoticeCollector';

const notices = { execute: jest.fn() };
const setup = new MarketDataNoticeCollector(notices as never);
const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'family-1' },
];
const request = { localDate: '2026-11-30', ownerNames: { 'family-1': 'Casa Exemplo' }, owners };

beforeEach(() => jest.clearAllMocks());

it('SHOULD read the reasons with the owners of the page AND the local date', async () => {
  notices.execute.mockResolvedValue({ investorOwners: [], notices: [] });

  expect(await setup.collect(request)).toEqual([]);
  expect(notices.execute).toHaveBeenCalledWith({
    accessibleOwners: owners,
    localDate: '2026-11-30',
  });
});

it('SHOULD make one DUE_TODAY item per investor owner and reason with the numbers in the snapshot', async () => {
  notices.execute.mockResolvedValue({
    investorOwners: [owners[0], owners[1]],
    notices: [
      {
        percent: 85,
        reason: 'BRAPI_RESERVED',
        resetsOn: '2026-12-01',
        sourceId: 'BRAPI_RESERVED:2026-11',
      },
      { count: 3, reason: 'CLOSE_MISSING', sourceId: 'CLOSE_MISSING:B32026-11-30' },
    ],
  });

  const items = await setup.collect(request);

  expect(items).toHaveLength(4);
  expect(items[0]).toEqual({
    dueDate: '2026-11-30',
    module: 'INVESTMENT',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    route: '/settings/investments/data-sources',
    snapshot: {
      count: undefined,
      description: 'BRAPI_RESERVED',
      ownerName: undefined,
      percent: 85,
      reason: 'BRAPI_RESERVED',
      resetsOn: '2026-12-01',
    },
    sourceId: 'BRAPI_RESERVED:2026-11',
    state: 'DUE_TODAY',
    type: 'MARKET_DATA_SOURCE',
  });
  expect(items[2].snapshot.ownerName).toBe('Casa Exemplo');
});

it('SHOULD read nothing WHEN the page has no owners', async () => {
  expect(await setup.collect({ ...request, owners: [] })).toEqual([]);
  expect(notices.execute).not.toHaveBeenCalled();
});
