import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { FinanceInboxKind, FinanceInboxSource } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { FinanceInboxNoticeCollector } from './FinanceInboxNoticeCollector';

const inbox = { execute: jest.fn() };
const setup = new FinanceInboxNoticeCollector(inbox as never);
const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { owner: OwnerType.FAMILY, ownerId: 'family-1' },
];

function item(overrides: Partial<ConstructorParameters<typeof FinanceInboxItemEntity>[0]> = {}) {
  return new FinanceInboxItemEntity({
    amount: 1234,
    createdAt: new Date('2026-12-16T12:00:00Z'),
    date: '2026-12-16',
    description: 'Bakery',
    id: 'inbox-1',
    kind: FinanceInboxKind.EXPENSE,
    owner: OwnerType.USER,
    ownerId: 'user-1',
    source: FinanceInboxSource.API,
    updatedAt: new Date('2026-12-16T12:00:00Z'),
    ...overrides,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  inbox.execute.mockResolvedValue([]);
});

describe('FinanceInboxNoticeCollector', () => {
  it('SHOULD build one DUE_TODAY item per owner with open items AND their count', async () => {
    inbox.execute.mockResolvedValue([
      item({ id: 'inbox-1' }),
      item({ id: 'inbox-2' }),
      item({ id: 'inbox-3', owner: OwnerType.FAMILY, ownerId: 'family-1' }),
    ]);

    const result = await setup.collect({
      localDate: '2026-12-16',
      mode: 'summary',
      ownerNames: { 'family-1': 'Casa Exemplo' },
      owners,
    });

    expect(inbox.execute).toHaveBeenCalledWith({ accessibleOwners: owners });
    expect(result).toEqual([
      {
        dueDate: '2026-12-16',
        module: 'FINANCE',
        owner: OwnerType.USER,
        ownerId: 'user-1',
        route: '/financial/inbox',
        snapshot: { count: 2, description: 'To record', ownerName: undefined },
        sourceId: 'USER:user-1',
        state: 'DUE_TODAY',
        type: 'FINANCE_INBOX',
      },
      {
        dueDate: '2026-12-16',
        module: 'FINANCE',
        owner: OwnerType.FAMILY,
        ownerId: 'family-1',
        route: '/financial/inbox',
        snapshot: { count: 1, description: 'Casa Exemplo', ownerName: 'Casa Exemplo' },
        sourceId: 'FAMILY:family-1',
        state: 'DUE_TODAY',
        type: 'FINANCE_INBOX',
      },
    ]);
  });

  it('SHOULD stay silent for owners without open items AND ask for nothing without owners', async () => {
    inbox.execute.mockResolvedValue([item({ owner: OwnerType.FAMILY, ownerId: 'family-2' })]);

    expect(await setup.collect({ localDate: '2026-12-16', ownerNames: {}, owners })).toEqual([]);

    inbox.execute.mockClear();

    expect(await setup.collect({ localDate: '2026-12-16', ownerNames: {}, owners: [] })).toEqual(
      [],
    );
    expect(inbox.execute).not.toHaveBeenCalled();
  });

  it('SHOULD be summary only (the urgent step never asks for it)', async () => {
    inbox.execute.mockResolvedValue([item()]);

    expect(
      await setup.collect({
        localDate: '2026-12-16',
        mode: 'urgent',
        ownerNames: {},
        owners,
      }),
    ).toEqual([]);
    expect(inbox.execute).not.toHaveBeenCalled();
  });

  it('SHOULD add the OPEN reinvestment item on the last day of the month only', async () => {
    const open = item({
      amount: 30000,
      description: 'Reinvestment Dec 2026',
      id: 'reinvestment-1',
      month: '2026-12-01',
      source: FinanceInboxSource.REINVESTMENT,
    });

    inbox.execute.mockResolvedValue([open]);

    const lastDay = await setup.collect({
      localDate: '2026-12-31',
      mode: 'summary',
      ownerNames: {},
      owners: [owners[0]],
    });

    expect(lastDay[0].snapshot).toEqual({
      count: 1,
      description: 'To record',
      ownerName: undefined,
      reinvestmentCents: 30000,
      reinvestmentMonth: '2026-12',
    });

    const otherDay = await setup.collect({
      localDate: '2026-12-30',
      mode: 'summary',
      ownerNames: {},
      owners: [owners[0]],
    });

    expect(otherDay[0].snapshot).toEqual({
      count: 1,
      description: 'To record',
      ownerName: undefined,
    });
  });

  it('SHOULD ignore a reinvestment item of another month', async () => {
    inbox.execute.mockResolvedValue([
      item({
        id: 'reinvestment-1',
        month: '2026-11-01',
        source: FinanceInboxSource.REINVESTMENT,
      }),
    ]);

    const [result] = await setup.collect({
      localDate: '2026-12-31',
      mode: 'summary',
      ownerNames: {},
      owners: [owners[0]],
    });

    expect(result.snapshot.reinvestmentCents).toBeUndefined();
  });
});
