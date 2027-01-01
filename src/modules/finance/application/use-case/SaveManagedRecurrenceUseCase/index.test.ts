import { RecurrenceUnit } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

const input = {
  accessibleOwners: mocks.accessibleOwners,
  owner: OwnerType.USER,
  ownerId: 'user-id',
  routineId: 'routine-1',
  rule: { interval: 6, unit: RecurrenceUnit.MONTH },
  schedule: {
    mode: 'FROM_LAST_DONE' as const,
    openDate: '2027-03-12',
    taskEndDate: null,
    taskStartDate: '2027-01-01',
  },
  taskId: 'task-1',
  template: {
    accountId: 'account-1',
    categoryId: 'category-1',
    description: 'Pest control',
    value: 35_000,
  },
};

describe('SaveManagedRecurrenceUseCase', () => {
  it('SHOULD create one active series with routine_managed, the task link AND no real row', async () => {
    const { recurrence } = await setup.execute(input);

    expect(recurrence).toBe(mocks.series);
    expect(mocks.recurrenceRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: 'account-1',
        currency: 'BRL',
        endDate: null,
        firstNumber: 1,
        frequency: { interval: 6, unit: 'MONTH' },
        lastGeneratedNumber: 0,
        nextOccurrenceDate: '2027-03-12',
        projected: false,
        routineId: 'routine-1',
        routineManaged: true,
        routineTaskId: 'task-1',
        rows: [],
        startDate: '2027-03-12',
        status: 'ACTIVE',
        type: 'EXPENSE',
        value: 35_000,
      }),
    );
    expect(mocks.recurrenceRepository.updateManaged).not.toHaveBeenCalled();
    expect(mocks.gate.invalidate).toHaveBeenCalledWith(['user-id']);
  });

  it('SHOULD update the same series id in place WHEN the task already has an active plan', async () => {
    mocks.recurrenceRepository.findActiveManagedByTaskId.mockResolvedValue(mocks.series);
    mocks.recurrenceRepository.findRealStats.mockResolvedValue({
      highestNumber: 3,
      lastDate: '2027-01-01',
    });

    await setup.execute({ ...input, template: { ...input.template, value: 40_000 } });

    expect(mocks.recurrenceRepository.create).not.toHaveBeenCalled();
    expect(mocks.recurrenceRepository.updateManaged).toHaveBeenCalledWith({
      id: 'series-1',
      patch: expect.objectContaining({
        accountId: 'account-1',
        creditCardId: null,
        firstNumber: 4,
        lastGeneratedNumber: 0,
        skippedNumbers: [9],
        value: 40_000,
      }),
      tags: [],
    });
  });

  it('SHOULD create a card series as projected AND take the currency of the card', async () => {
    mocks.ensureConsistency.execute.mockResolvedValue({ card: { currency: 'USD' } });

    await setup.execute({
      ...input,
      template: {
        categoryId: 'category-1',
        creditCardId: 'card-1',
        description: 'Vet',
        value: 100,
      },
    });

    expect(mocks.recurrenceRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ creditCardId: 'card-1', currency: 'USD', projected: true }),
    );
  });

  it('SHOULD answer EXPENSE_SOURCE_NOT_ALLOWED for another owner account AND EXPENSE_CATEGORY_NOT_ALLOWED for a system category', async () => {
    mocks.ensureConsistency.execute.mockRejectedValueOnce(
      Object.assign(new Error('Account belongs to another owner'), { getStatus: () => 400 }),
    );
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'EXPENSE_SOURCE_NOT_ALLOWED' },
    });

    mocks.ensureConsistency.execute.mockRejectedValueOnce(
      Object.assign(new Error('System category is reserved'), { getStatus: () => 422 }),
    );
    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'EXPENSE_CATEGORY_NOT_ALLOWED' },
    });
    expect(mocks.recurrenceRepository.create).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a write on an archived family, a zero value AND both sources', async () => {
    await expect(
      setup.execute({
        ...input,
        accessibleOwners: [{ archived: true, owner: OwnerType.USER, ownerId: 'user-id' }],
      }),
    ).rejects.toThrow();
    await expect(
      setup.execute({ ...input, template: { ...input.template, value: 0 } }),
    ).rejects.toThrow();
    await expect(
      setup.execute({ ...input, template: { ...input.template, creditCardId: 'card-1' } }),
    ).rejects.toThrow();
    await expect(
      setup.execute({ ...input, rule: { interval: 99, unit: RecurrenceUnit.YEAR } }),
    ).rejects.toThrow();
  });

  it('SHOULD store the tags by name AND refuse a tag the owner cannot use', async () => {
    mocks.tagRepository.findTagsByIds.mockResolvedValue([
      { id: 'tag-1', name: 'home', scopes: [{ owner: 'USER', ownerId: 'user-id' }] },
    ]);

    await setup.execute({ ...input, template: { ...input.template, tagIds: ['tag-1'] } });
    expect(mocks.recurrenceRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ tags: ['home'] }),
    );

    mocks.tagRepository.findTagsByIds.mockResolvedValue([
      { id: 'tag-1', name: 'home', scopes: [{ owner: 'USER', ownerId: 'other' }] },
    ]);
    await expect(
      setup.execute({ ...input, template: { ...input.template, tagIds: ['tag-1'] } }),
    ).rejects.toThrow('Tag not found');
  });
});
