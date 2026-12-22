import { Test } from '@nestjs/testing';

import { GetAccountsSavingsValuesUseCase } from '@finance/application/use-case/GetAccountsSavingsValuesUseCase';
import { GOAL_EXTERNAL_SOURCE } from '@finance/domain/repository';

import { dayBefore, GoalFiguresService, viewSource } from './index';

const accountValues = { execute: jest.fn() };
const accountRepository = { findPaidTransferInflows: jest.fn() };
const external = { assetFigures: jest.fn() };
const days = {
  dates: ['2026-12-03', '2026-11-30'],
  from: '2026-12-01',
  to: '2026-12-03',
  today: '2026-12-03',
};
let setup: GoalFiguresService;

beforeEach(async () => {
  jest.clearAllMocks();
  accountValues.execute.mockResolvedValue([]);
  accountRepository.findPaidTransferInflows.mockResolvedValue([]);
  external.assetFigures.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      GoalFiguresService,
      { provide: GetAccountsSavingsValuesUseCase, useValue: accountValues },
      { provide: 'IFinanceAccountRepository', useValue: accountRepository },
      { provide: GOAL_EXTERNAL_SOURCE, useValue: external },
    ],
  }).compile();

  setup = module.get(GoalFiguresService);
});

describe('dayBefore', () => {
  it('SHOULD return the previous calendar day across months and years', () => {
    expect(dayBefore('2026-12-01')).toBe('2026-11-30');
    expect(dayBefore('2027-01-01')).toBe('2026-12-31');
    expect(dayBefore('2028-03-01')).toBe('2028-02-29');
  });
});

describe('GoalFiguresService.load', () => {
  it('SHOULD make one grouped read of each kind for any number of sources', async () => {
    accountValues.execute.mockResolvedValue([{ id: 'a1' }, { id: 'a2' }]);
    external.assetFigures.mockResolvedValue([{ id: 'x1' }]);

    const figures = await setup.load(
      { accountIds: ['a1', 'a2', 'a1'], assetIds: ['x1'], sinceStartAccountIds: ['a2'] },
      days,
    );

    expect(accountValues.execute).toHaveBeenCalledTimes(1);
    expect(accountValues.execute).toHaveBeenCalledWith({
      accountIds: ['a1', 'a2'],
      dates: days.dates,
      inflows: { from: '2026-12-01', to: '2026-12-03' },
      today: '2026-12-03',
    });
    expect(accountRepository.findPaidTransferInflows).toHaveBeenCalledWith({
      accountIds: ['a2'],
      from: '2026-12-01',
      to: '2026-12-03',
    });
    expect(external.assetFigures).toHaveBeenCalledWith({
      assetIds: ['x1'],
      contributions: { from: '2026-12-01', to: '2026-12-03' },
      dates: days.dates,
      today: '2026-12-03',
    });
    expect([...figures.accounts.keys()]).toEqual(['a1', 'a2']);
    expect([...figures.assets.keys()]).toEqual(['x1']);
  });

  it('SHOULD skip the reads that have nothing to ask', async () => {
    await setup.load({ accountIds: [], assetIds: [], sinceStartAccountIds: [] }, days);

    expect(accountValues.execute).not.toHaveBeenCalled();
    expect(accountRepository.findPaidTransferInflows).not.toHaveBeenCalled();
    expect(external.assetFigures).not.toHaveBeenCalled();
  });
});

describe('viewSource', () => {
  const figures = {
    accounts: new Map([
      [
        'a1',
        {
          archived: true,
          balances: { '2026-11-30': 50000, '2026-12-03': 90000 },
          currency: 'BRL',
          id: 'a1',
          inflow: 40000,
          name: 'Savings',
          type: 'SAVINGS',
        },
      ],
    ]),
    assets: new Map([
      [
        'x1',
        {
          archived: false,
          assetClass: 'FOREIGN_STOCK',
          contribution: 15000,
          id: 'x1',
          name: 'Stock',
          owner: 'USER' as never,
          ownerId: 'user-1',
          rateMissing: true,
          values: { '2026-11-30': 1000, '2026-12-03': 2000 },
        },
      ],
    ]),
    transferIns: [],
  };
  const day = { startDay: '2026-11-30', today: '2026-12-03' };

  it('SHOULD count an account and report its archive state and what came in', () => {
    const view = viewSource(
      {
        accountId: 'a1',
        assetId: null,
        baseline: null,
        cap: null,
        kind: 'ACCOUNT',
        mode: 'WHOLE_BALANCE',
      },
      new Set(['a1']),
      figures,
      day,
    );

    expect(view).toMatchObject({
      accountType: 'SAVINGS',
      archived: true,
      cameIn: 40000,
      counted: 90000,
      name: 'Savings',
      value: 90000,
      valueStart: 50000,
    });
  });

  it('SHOULD count 0 for an asset with no dollar rate but keep its BUY gross as came in', () => {
    const view = viewSource(
      {
        accountId: null,
        assetId: 'x1',
        baseline: null,
        cap: null,
        kind: 'ASSET',
        mode: 'WHOLE_BALANCE',
      },
      new Set(),
      figures,
      day,
    );

    expect(view).toMatchObject({
      assetClass: 'FOREIGN_STOCK',
      cameIn: 15000,
      counted: 0,
      rateMissing: true,
    });
  });

  it('SHOULD count 0 and an empty name for a source that no longer exists', () => {
    const view = viewSource(
      {
        accountId: 'gone',
        assetId: null,
        baseline: null,
        cap: null,
        kind: 'ACCOUNT',
        mode: 'WHOLE_BALANCE',
      },
      new Set(),
      figures,
      day,
    );

    expect(view).toMatchObject({ cameIn: 0, counted: 0, name: '', value: 0 });
  });
});
