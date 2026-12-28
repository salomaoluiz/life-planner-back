import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';

import { FinanceRoutineExpenseDatasource } from './index';

const client = { $queryRaw: jest.fn() };
const params = {
  from: '2026-09-26',
  limit: 30,
  owners: [
    { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
    { owner: OwnerType.USER, ownerId: 'user-1' },
  ],
  readableOwners: [{ owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
  routineId: 'routine-1',
  to: '2026-12-25',
};
let setup: FinanceRoutineExpenseDatasource;

function statement(): { sql: string; values: unknown[] } {
  return client.$queryRaw.mock.calls[0][0] as { sql: string; values: unknown[] };
}

beforeEach(async () => {
  jest.resetAllMocks();
  client.$queryRaw.mockResolvedValue([{ group_id: 'g1' }]);

  const module = await Test.createTestingModule({
    providers: [FinanceRoutineExpenseDatasource, { provide: Database, useValue: { client } }],
  }).compile();

  setup = module.get(FinanceRoutineExpenseDatasource);
});

describe('findCandidates', () => {
  it('SHOULD read one page in ONE statement with the four groups', async () => {
    await expect(setup.findCandidates(params)).resolves.toEqual([{ group_id: 'g1' }]);

    expect(client.$queryRaw).toHaveBeenCalledTimes(1);

    const { sql } = statement();

    for (const group of ['SINGLE', 'INSTALLMENT_PLAN', 'RECURRENCE', 'SPLIT']) {
      expect(sql).toContain(`'${group}'`);
    }
  });

  it('SHOULD exclude this routine, transfers, stock purchases, external locks and system categories', async () => {
    await setup.findCandidates(params);

    const { sql } = statement();

    expect(sql).toContain('"routine_id" IS DISTINCT FROM');
    expect(sql).toContain('"transfer_id" IS NULL');
    expect(sql).toContain('"stock_purchase_id" IS NULL');
    expect(sql).toContain('"external_lock" IS NULL');
    expect(sql).toContain('cat."system_key" IS NULL');
    expect(sql).toContain('"to_account_id" IS NULL');
    expect(sql).not.toContain('"trip_id"');
  });

  it('SHOULD order newest first AND read limit + 1', async () => {
    await setup.findCandidates(params);

    expect(statement().sql).toContain('ORDER BY c."d" DESC, c."group_id" DESC');
    expect(statement().sql).toContain('LIMIT ?');
    const { values } = statement();

    expect(values[values.length - 1]).toBe(31);
  });

  it('SHOULD page by the keyset (date, id) comparison', async () => {
    await setup.findCandidates({ ...params, cursor: '2026-12-01|g9' });

    expect(statement().sql).toContain('(c."d", c."group_id") <');
    expect(statement().values).toEqual(expect.arrayContaining(['2026-12-01', 'g9']));
  });

  it('SHOULD search description, notes and category with the accent-insensitive matcher AND escape wildcards', async () => {
    await setup.findCandidates({ ...params, q: '  Vétérinário_% ' });

    expect(statement().sql).toContain('immutable_unaccent');
    expect(statement().sql).toContain('cat."name"');
    expect(statement().values).toContain('%Vétérinário\\_\\%%');
  });

  it('SHOULD return the name of the current routine only for readable owners', async () => {
    await setup.findCandidates(params);

    expect(statement().sql).toContain('LEFT JOIN "routines" rt');
    expect(statement().sql).toContain('CASE WHEN (rt."owner", rt."owner_id") IN');

    client.$queryRaw.mockClear();
    await setup.findCandidates({ ...params, readableOwners: [] });

    expect(statement().sql).toContain('NULL::text AS "current_routine_name"');
  });
});

describe('findSuggestions', () => {
  it('SHOULD run ONE statement scoring category and normalized description of the linked rows', async () => {
    await setup.findSuggestions({ ...params, limit: 10 });

    expect(client.$queryRaw).toHaveBeenCalledTimes(1);

    const { sql, values } = statement();

    expect(sql).toContain('WITH linked AS');
    expect(sql).toContain('immutable_unaccent(trim(t."description"))');
    expect(sql).toContain('"score" > 0');
    expect(sql).toContain('ORDER BY c."score" DESC, c."d" DESC, c."group_id" DESC');
    expect(values[values.length - 1]).toBe(10);
  });
});

describe('findRowsPage (spec 187 FR 14)', () => {
  it('SHOULD read the month ordered by date then id with 31 rows in ONE statement', async () => {
    await expect(
      setup.findRowsPage({ limit: 30, month: '2026-02', routineId: 'routine-1' }),
    ).resolves.toEqual([{ group_id: 'g1' }]);

    expect(client.$queryRaw).toHaveBeenCalledTimes(1);

    const { sql, values } = statement();

    expect(sql).toContain('ORDER BY t."date" ASC, t."id" ASC');
    expect(sql).toContain('"routine_id" = ');
    expect(values).toEqual(['routine-1', '2026-02-01', '2026-02-28', 31]);
  });

  it('SHOULD add the keyset condition WHEN a cursor comes', async () => {
    await setup.findRowsPage({
      cursor: '2026-12-10|row-9',
      limit: 30,
      month: '2026-12',
      routineId: 'routine-1',
    });

    const { sql, values } = statement();

    expect(sql).toContain('(t."date", t."id") > (');
    expect(values).toEqual(['routine-1', '2026-12-01', '2026-12-31', '2026-12-10', 'row-9', 31]);
  });
});

describe('findTotals (spec 187 FR 14-15)', () => {
  it('SHOULD group the BRL rows and list the foreign ones in ONE statement', async () => {
    await setup.findTotals({
      from: '2024-02-01',
      routineId: 'routine-1',
      to: '2026-02-28',
      today: '2026-02-10',
    });

    expect(client.$queryRaw).toHaveBeenCalledTimes(1);

    const { sql, values } = statement();

    expect(sql).toContain('GROUP BY to_char(t."date", \'YYYY-MM\'), t."routine_task_id"');
    expect(sql).toContain('UNION ALL');
    expect(sql).toContain('t."currency" = \'BRL\'');
    expect(sql).toContain('t."currency" <> \'BRL\'');
    expect(sql).toContain('t."credit_card_id" IS NOT NULL AND NOT t."projected"');
    expect(sql).toContain('t."paid" IS TRUE');
    expect(sql).toContain('CASE t."type" WHEN \'EXPENSE\' THEN t."value" ELSE -t."value" END');
    expect(values).toContain('2024-02-01');
    expect(values).toContain('2026-02-28');
    expect(values).toContain('2026-02-10');
  });
});
