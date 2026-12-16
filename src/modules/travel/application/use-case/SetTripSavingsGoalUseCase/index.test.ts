import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import {
  savingsGoalFixture,
  savingsGoalRepositorySpies,
} from '@travel/domain/entity/mocks/savingsGoal.fixture';
import { tripFixture, tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { TripSavingsSourceKind, TripStatus } from '@travel/domain/enum';

import { SetTripSavingsGoalUseCase } from './index';

const trips = tripRepositorySpies();
const goals = savingsGoalRepositorySpies();
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const account = {
  archived: false,
  id: 'acc-1',
  kind: TripSavingsSourceKind.ACCOUNT,
  owner: OwnerType.USER,
  ownerId: 'user-1',
};
const base = {
  accessibleOwners: owners,
  deadline: '2027-04-11',
  followBudget: false,
  hasBudget: false,
  id: 'trip-1',
  sourceInfo: [account],
  sources: [{ accountId: 'acc-1', capAmount: null, kind: TripSavingsSourceKind.ACCOUNT }],
  targetAmount: 1500000,
  userId: 'user-1',
};
let useCase: SetTripSavingsGoalUseCase;

async function code(promise: Promise<unknown>): Promise<string> {
  const error = await promise.catch((caught: UnprocessableEntityException) => caught);

  return (error as UnprocessableEntityException).getResponse() as unknown as string;
}

beforeEach(async () => {
  jest.resetAllMocks();
  trips.findById.mockResolvedValue(tripFixture());
  goals.findByTripId.mockResolvedValue(null);
  goals.save.mockResolvedValue({
    created: true,
    goal: savingsGoalFixture(),
    transferUnlinked: false,
  });

  const module = await Test.createTestingModule({
    providers: [
      SetTripSavingsGoalUseCase,
      { provide: 'ITripRepository', useValue: trips },
      { provide: 'ITripSavingsGoalRepository', useValue: goals },
    ],
  }).compile();

  useCase = module.get(SetTripSavingsGoalUseCase);
});

describe('SetTripSavingsGoalUseCase', () => {
  it('SHOULD save the goal with the sources in the order sent', async () => {
    const result = await useCase.execute(base);

    expect(goals.save).toHaveBeenCalledWith(
      'trip-1',
      {
        deadline: '2027-04-11',
        followBudget: false,
        sources: [{ accountId: 'acc-1', capAmount: null, kind: TripSavingsSourceKind.ACCOUNT }],
        targetAmount: 1500000,
      },
      'user-1',
    );
    expect(result.created).toBe(true);
  });

  it('SHOULD drop the typed target WHEN the goal follows the budget', async () => {
    await useCase.execute({ ...base, followBudget: true, hasBudget: true });

    expect(goals.save.mock.calls[0][1]).toMatchObject({ followBudget: true, targetAmount: null });
  });

  it('SHOULD answer SAVINGS_TARGET_REQUIRED without a target or without a budget to follow', async () => {
    expect(JSON.stringify(await code(useCase.execute({ ...base, targetAmount: null })))).toContain(
      'SAVINGS_TARGET_REQUIRED',
    );
    expect(JSON.stringify(await code(useCase.execute({ ...base, followBudget: true })))).toContain(
      'SAVINGS_TARGET_REQUIRED',
    );
  });

  it('SHOULD answer SAVINGS_DEADLINE_AFTER_START for a deadline after the departure', async () => {
    expect(
      JSON.stringify(await code(useCase.execute({ ...base, deadline: '2027-04-13' }))),
    ).toContain('SAVINGS_DEADLINE_AFTER_START');
  });

  it('SHOULD answer SAVINGS_TOO_MANY_SOURCES above 10', async () => {
    const sources = Array.from({ length: 11 }, (_, index) => ({
      accountId: `acc-${index}`,
      capAmount: null,
      kind: TripSavingsSourceKind.ACCOUNT,
    }));

    expect(JSON.stringify(await code(useCase.execute({ ...base, sources })))).toContain(
      'SAVINGS_TOO_MANY_SOURCES',
    );
  });

  it('SHOULD answer SAVINGS_SOURCE_DUPLICATE for the same account twice', async () => {
    const sources = [base.sources[0], base.sources[0]];

    expect(JSON.stringify(await code(useCase.execute({ ...base, sources })))).toContain(
      'SAVINGS_SOURCE_DUPLICATE',
    );
  });

  it('SHOULD answer SAVINGS_SOURCE_NOT_OWNER for an account of another owner or an unknown one', async () => {
    expect(
      JSON.stringify(
        await code(
          useCase.execute({
            ...base,
            sourceInfo: [{ ...account, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
          }),
        ),
      ),
    ).toContain('SAVINGS_SOURCE_NOT_OWNER');
    expect(JSON.stringify(await code(useCase.execute({ ...base, sourceInfo: [] })))).toContain(
      'SAVINGS_SOURCE_NOT_OWNER',
    );
    expect(
      JSON.stringify(
        await code(
          useCase.execute({
            ...base,
            sources: [{ capAmount: null, kind: TripSavingsSourceKind.ASSET }],
          }),
        ),
      ),
    ).toContain('SAVINGS_SOURCE_NOT_OWNER');
  });

  it('SHOULD refuse an archived source UNLESS the goal already has it', async () => {
    const archived = { ...base, sourceInfo: [{ ...account, archived: true }] };

    expect(JSON.stringify(await code(useCase.execute(archived)))).toContain(
      'SAVINGS_SOURCE_ARCHIVED',
    );

    goals.findByTripId.mockResolvedValue(savingsGoalFixture());

    await expect(useCase.execute(archived)).resolves.toBeDefined();
  });

  it('SHOULD refuse on a CANCELLED or DONE trip and on an archived family', async () => {
    trips.findById.mockResolvedValue(tripFixture({ status: TripStatus.CANCELLED }));
    await expect(useCase.execute(base)).rejects.toBeInstanceOf(UnprocessableEntityException);

    trips.findById.mockResolvedValue(tripFixture({ status: TripStatus.DONE }));
    await expect(useCase.execute(base)).rejects.toBeInstanceOf(UnprocessableEntityException);

    trips.findById.mockResolvedValue(tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }));
    await expect(
      useCase.execute({
        ...base,
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(goals.save).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 for a trip the caller cannot read', async () => {
    trips.findById.mockResolvedValue(null);

    await expect(useCase.execute(base)).rejects.toBeInstanceOf(NotFoundException);
  });
});
