import {
  caller,
  compile,
  failure,
  harness,
} from '@routine/application/use-case/pointsHarness.mocks';

import { GetRoutinePointsLedgerUseCase } from './index';

const base = { ...caller, familyId: 'fam-1', today: '2026-12-24' };

describe('GetRoutinePointsLedgerUseCase', () => {
  let setup: GetRoutinePointsLedgerUseCase;

  beforeEach(async () => {
    setup = await compile(GetRoutinePointsLedgerUseCase);
    harness.points.readLedger.mockResolvedValue({ items: [] });
  });

  it('SHOULD read the current month of the viewer with pages of 50', async () => {
    await setup.execute(base);

    expect(harness.points.readLedger).toHaveBeenCalledWith({
      cursor: undefined,
      familyId: 'fam-1',
      limit: 50,
      month: '2026-12',
      userId: 'user-1',
    });
  });

  it('SHOULD accept the month 24 back AND refuse older ones OR the future with a 400', async () => {
    await setup.execute({ ...base, cursor: 'c', month: '2024-12' });

    expect(harness.points.readLedger.mock.calls[0][0]).toMatchObject({
      cursor: 'c',
      month: '2024-12',
    });
    expect(await failure(setup.execute({ ...base, month: '2024-11' }))).toMatchObject({
      code: 'MONTH_OUT_OF_RANGE',
      status: 400,
    });
    expect(await failure(setup.execute({ ...base, month: '2027-01' }))).toMatchObject({
      status: 400,
    });
  });

  it('SHOULD answer 404 for a family the caller is not in', async () => {
    expect(await failure(setup.execute({ ...base, familyId: 'fam-x' }))).toMatchObject({
      status: 404,
    });
  });
});
