import { Test } from '@nestjs/testing';

import { RoutineLookupsService } from '@api/finance/v1/routine-lookups.service';
import TransactionEntityFixture from '@finance/domain/entity/mocks/TransactionEntity.fixture';
import { GetRoutineLookupsUseCase } from '@routine/application/use-case/GetRoutineLookupsUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

const lookupsSpy = jest.fn();
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const lookups = { accounts: {}, categories: {}, creditCards: {}, tags: {} };
let setup: RoutineLookupsService;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      RoutineLookupsService,
      { provide: GetRoutineLookupsUseCase, useValue: { execute: lookupsSpy } },
    ],
  }).compile();

  setup = module.get(RoutineLookupsService);
});

describe('RoutineLookupsService (spec 187 rule 20)', () => {
  it('SHOULD NOT read anything AND return the lookups untouched WHEN no row is linked to a routine', async () => {
    const rows = [new TransactionEntityFixture().build()];

    await expect(setup.attach(owners, rows, lookups)).resolves.toBe(lookups);
    expect(lookupsSpy).not.toHaveBeenCalled();
  });

  it('SHOULD read ONCE for a whole list AND key the routines AND the tasks by id', async () => {
    const rows = ['r1', 'r1', 'r2'].map((routineId, index) => ({
      ...new TransactionEntityFixture().build(),
      routineId,
      routineTaskId: index === 0 ? 't1' : null,
    }));

    lookupsSpy.mockResolvedValue({
      routines: [{ color: '#112233', icon: 'paw', id: 'r1', name: 'Pet care' }],
      tasks: [{ id: 't1', name: 'Yearly vaccine' }],
    });

    const result = await setup.attach(owners, rows, lookups);

    expect(lookupsSpy).toHaveBeenCalledTimes(1);
    expect(lookupsSpy).toHaveBeenCalledWith({
      accessibleOwners: owners,
      routineIds: ['r1', 'r2'],
      taskIds: ['t1'],
    });
    // r2 is not readable: it is simply absent (the row shows no chip).
    expect(result.routines).toEqual({
      r1: { color: '#112233', icon: 'paw', id: 'r1', name: 'Pet care' },
    });
    expect(result.routineTasks).toEqual({ t1: { id: 't1', name: 'Yearly vaccine' } });
    expect(result.accounts).toBe(lookups.accounts);
  });
});
