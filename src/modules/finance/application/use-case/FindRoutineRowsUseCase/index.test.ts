import {
  familyRoutine,
  routineAccessibleOwners,
  routineExpenseRow,
  routineRepositorySpies,
} from '@finance/domain/entity/mocks/RoutineLink.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { FindRoutineRowsUseCase } from './index';

const repository = routineRepositorySpies();
const base = {
  accessibleOwners: routineAccessibleOwners,
  actorUserId: 'user-1',
  month: '2026-12',
  routine: familyRoutine,
  today: '2026-12-25',
};
let setup: FindRoutineRowsUseCase;

beforeEach(() => {
  jest.resetAllMocks();
  setup = new FindRoutineRowsUseCase(repository as never);
});

describe('FindRoutineRowsUseCase (spec 187 FR 14)', () => {
  it('SHOULD read one page of the month and flag what did not happen as planned', async () => {
    repository.findRowsPage.mockResolvedValue([
      routineExpenseRow({ id: 'a' }),
      routineExpenseRow({ date: '2026-12-24', id: 'b', paid: false }),
      routineExpenseRow({ id: 'c', isCardRow: true, paid: false, projected: true }),
      routineExpenseRow({ date: '2026-12-07', id: 'd', isCardRow: true, paid: false }),
    ]);

    const result = await setup.execute(base);

    expect(repository.findRowsPage).toHaveBeenCalledWith({
      cursor: undefined,
      limit: 30,
      month: '2026-12',
      routineId: 'routine-1',
    });
    expect(result.items.map((item) => [item.id, item.planned])).toEqual([
      ['a', false],
      ['b', true],
      ['c', true],
      ['d', false],
    ]);
    expect(result.nextCursor).toBeNull();
  });

  it('SHOULD return the 31st row as the cursor of the next page and not list it', async () => {
    repository.findRowsPage.mockResolvedValue(
      Array.from({ length: 31 }, (_, index) =>
        routineExpenseRow({ id: `row-${String(index).padStart(2, '0')}` }),
      ),
    );

    const result = await setup.execute({ ...base, cursor: '2026-12-01|row-00' });

    expect(result.items).toHaveLength(30);
    expect(result.nextCursor).toBe('2026-12-03|row-29');
    expect(repository.findRowsPage).toHaveBeenCalledWith(
      expect.objectContaining({ cursor: '2026-12-01|row-00' }),
    );
  });

  it('SHOULD hide the source and the open flag of another member personal row, keeping the payer', async () => {
    repository.findRowsPage.mockResolvedValue([
      routineExpenseRow({ id: 'mine', owner: OwnerType.USER, ownerId: 'user-1' }),
      routineExpenseRow({ id: 'other', owner: OwnerType.USER, ownerId: 'user-2' }),
    ]);

    const [mine, other] = (await setup.execute(base)).items;

    expect(mine).toMatchObject({
      canOpen: true,
      canRemove: true,
      payerId: 'user-1',
      personal: true,
    });
    expect(mine.sourceName).toBe('Nubank');
    expect(other).toMatchObject({
      canOpen: false,
      canRemove: false,
      payerId: 'user-2',
      personal: true,
    });
    expect(other).not.toHaveProperty('sourceName');
  });

  it('SHOULD keep installment and occurrence and mark nothing removable WHEN the routine is archived', async () => {
    repository.findRowsPage.mockResolvedValue([
      routineExpenseRow({ installment: { count: 3, number: 2 }, occurrence: { number: 4 } }),
    ]);

    const [item] = (await setup.execute({ ...base, routine: { ...familyRoutine, archived: true } }))
      .items;

    expect(item).toMatchObject({ canRemove: false, installment: { count: 3, number: 2 } });
    expect(item.occurrence).toEqual({ number: 4 });
    expect(item.payerId).toBeUndefined();
  });
});
