import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { BudgetCategoryRefusal } from '@travel/domain/enum';

import { base, budgetSpies, setup, spies, tripFixture } from './index.mocks';

const allowed = { allowed: ['food', 'lodging'], refused: [] };
const input = {
  ...base,
  allowed,
  lines: [
    { amount: 400000, categoryId: 'food', inDaily: true },
    { amount: 800000, categoryId: 'lodging', inDaily: false },
  ],
  otherAmount: 150000,
  otherInDaily: false,
};

async function refusal(promise: Promise<unknown>): Promise<Record<string, unknown>> {
  try {
    await promise;
  } catch (error) {
    return (error as UnprocessableEntityException).getResponse() as Record<string, unknown>;
  }

  throw new Error('not refused');
}

describe('SetTripBudgetUseCase', () => {
  beforeEach(() => {
    budgetSpies.findByTripId.mockResolvedValue(null);
    budgetSpies.save.mockResolvedValue({ budget: { tripId: 'trip-1' }, created: true });
  });

  it('SHOULD save the lines in the order sent AND report the first save as created', async () => {
    const result = await setup.execute(input);

    expect(budgetSpies.save).toHaveBeenCalledWith('trip-1', {
      lines: input.lines,
      otherAmount: 150000,
      otherInDaily: false,
    });
    expect(result).toMatchObject({ created: true });
  });

  it('SHOULD default every flag to in daily WHEN an old client omits them', async () => {
    await setup.execute({
      ...base,
      allowed,
      lines: [{ amount: 400000, categoryId: 'food' }],
      otherAmount: null,
    });

    expect(budgetSpies.save).toHaveBeenCalledWith('trip-1', {
      lines: [{ amount: 400000, categoryId: 'food', inDaily: true }],
      otherAmount: null,
      otherInDaily: true,
    });
  });

  it('SHOULD refuse an empty budget AND a duplicated category with their codes', async () => {
    expect(await refusal(setup.execute({ ...input, lines: [], otherAmount: null }))).toMatchObject({
      code: 'BUDGET_EMPTY',
    });
    expect(
      await refusal(
        setup.execute({
          ...input,
          lines: [
            { amount: 1, categoryId: 'food' },
            { amount: 2, categoryId: 'food' },
          ],
        }),
      ),
    ).toMatchObject({ code: 'DUPLICATE_CATEGORY' });
    expect(budgetSpies.save).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a category the owner cannot use with the reason', async () => {
    const body = await refusal(
      setup.execute({
        ...input,
        allowed: {
          allowed: ['lodging'],
          refused: [{ categoryId: 'food', reason: BudgetCategoryRefusal.NOT_EXPENSE }],
        },
      }),
    );

    expect(body).toMatchObject({
      categoryId: 'food',
      code: 'CATEGORY_NOT_ALLOWED',
      reason: 'NOT_EXPENSE',
    });
  });

  it('SHOULD refuse a category that is neither allowed nor refused (not read)', async () => {
    const body = await refusal(
      setup.execute({ ...input, allowed: { allowed: ['lodging'], refused: [] } }),
    );

    expect(body).toMatchObject({ categoryId: 'food', reason: 'NOT_READABLE' });
  });

  it('SHOULD keep an archived category that already has a line AND refuse a new one', async () => {
    const archived = {
      allowed: ['lodging'],
      refused: [{ categoryId: 'food', reason: BudgetCategoryRefusal.ARCHIVED }],
    };

    budgetSpies.findByTripId.mockResolvedValue({ lines: [{ categoryId: 'food' }] });
    await setup.execute({ ...input, allowed: archived });
    expect(budgetSpies.save).toHaveBeenCalled();

    budgetSpies.findByTripId.mockResolvedValue(null);
    budgetSpies.save.mockClear();
    expect(await refusal(setup.execute({ ...input, allowed: archived }))).toMatchObject({
      reason: 'ARCHIVED',
    });
    expect(budgetSpies.save).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 for an unreadable trip AND 422 for an archived family', async () => {
    spies.findById.mockResolvedValue(tripFixture({ ownerId: 'someone-else' }));
    await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);

    spies.findById.mockResolvedValue(tripFixture({ owner: OwnerType.FAMILY, ownerId: 'fam-1' }));
    await expect(
      setup.execute({
        ...input,
        accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' }],
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
  it('SHOULD refuse an idea with 422 TRIP_IS_IDEA without saving (spec 164 FR 22)', async () => {
    spies.findById.mockResolvedValue(
      tripFixture({ endDate: undefined, startDate: undefined, status: 'IDEA' as never }),
    );

    await expect(setup.execute(input)).rejects.toMatchObject({
      response: { code: 'TRIP_IS_IDEA' },
      status: 422,
    });
    expect(budgetSpies.save).not.toHaveBeenCalled();
  });
});
