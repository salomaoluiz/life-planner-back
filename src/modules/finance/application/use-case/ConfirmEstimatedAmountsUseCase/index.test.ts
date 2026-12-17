import { UnprocessableEntityException } from '@nestjs/common';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { ConfirmEstimatedAmountsUseCase } from './index';

const repository = { confirmAmounts: jest.fn(), findConfirmRows: jest.fn() };
const useCase = new ConfirmEstimatedAmountsUseCase(repository as never);
const owners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];

function row(id: string, overrides: Record<string, unknown> = {}) {
  return {
    amountEstimated: true,
    id,
    invoiceMonth: '2027-03',
    originalAmount: 8640,
    originalCurrency: 'EUR',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    ...overrides,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  repository.confirmAmounts.mockImplementation(async (items: { id: string }[]) =>
    items.map((item) => ({ id: item.id, iofAmount: null, value: 1 })),
  );
});

async function errorsOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return (error as UnprocessableEntityException).getResponse();
  }

  return undefined;
}

describe('execute', () => {
  const id1 = '11111111-1111-4111-8111-111111111111';
  const id2 = '22222222-2222-4222-8222-222222222222';

  it('SHOULD compute the base from the rate AND the IOF, and accept a row as it is', async () => {
    repository.findConfirmRows.mockResolvedValue([row(id1), row(id2)]);

    await useCase.execute({
      accessibleOwners: owners,
      iofBp: 350,
      items: [
        { id: id1, rate: '6.28' },
        { accept: true, id: id2 },
      ],
    });

    expect(repository.confirmAmounts).toHaveBeenCalledWith([
      { accept: false, id: id1, iofAmount: 1899, value: 56158 },
      { accept: true, id: id2, iofAmount: null, value: 0 },
    ]);
  });

  it('SHOULD take the typed base of a row', async () => {
    repository.findConfirmRows.mockResolvedValue([row(id1)]);

    await useCase.execute({
      accessibleOwners: owners,
      iofBp: 350,
      items: [{ base: 54259, id: id1 }],
    });

    expect(repository.confirmAmounts).toHaveBeenCalledWith([
      { accept: false, id: id1, iofAmount: 1899, value: 56158 },
    ]);
  });

  it('SHOULD answer every failing item together AND write nothing', async () => {
    repository.findConfirmRows.mockResolvedValue([
      row(id1, { ownerId: 'user-2' }),
      row('33333333-3333-4333-8333-333333333333', { amountEstimated: false }),
      row('44444444-4444-4444-8444-444444444444', { originalAmount: null }),
      row('55555555-5555-4555-8555-555555555555', {
        owner: OwnerType.FAMILY,
        ownerId: 'fam-1',
      }),
    ]);

    const response = await errorsOf(
      useCase.execute({
        accessibleOwners: [
          ...owners,
          { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
        ],
        iofBp: 350,
        items: [
          { base: 100, id: id1 },
          { base: 100, id: '33333333-3333-4333-8333-333333333333' },
          { id: '44444444-4444-4444-8444-444444444444', rate: '6.2' },
          { base: 100, id: '55555555-5555-4555-8555-555555555555' },
          { base: 100, id: id2 },
        ],
      }),
    );

    expect(response).toMatchObject({
      code: 'CONFIRM_ITEMS_INVALID',
      errors: [
        { code: 'FORBIDDEN_ROW', id: id1 },
        { code: 'NOT_ESTIMATED', id: '33333333-3333-4333-8333-333333333333' },
        { code: 'NO_ORIGINAL_AMOUNT', id: '44444444-4444-4444-8444-444444444444' },
        { code: 'ARCHIVED_FAMILY', id: '55555555-5555-4555-8555-555555555555' },
        { code: 'NOT_FOUND', id: id2 },
      ],
    });
    expect(repository.confirmAmounts).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a rate that rounds to zero', async () => {
    repository.findConfirmRows.mockResolvedValue([row(id1, { originalAmount: 1 })]);

    const response = await errorsOf(
      useCase.execute({
        accessibleOwners: owners,
        iofBp: 0,
        items: [{ id: id1, rate: '0.001' }],
      }),
    );

    expect(response).toMatchObject({ errors: [{ code: 'VALUE_NOT_POSITIVE', id: id1 }] });
  });

  it('SHOULD require the IOF unless everything is accepted', async () => {
    repository.findConfirmRows.mockResolvedValue([row(id1)]);

    expect(
      await errorsOf(useCase.execute({ accessibleOwners: owners, items: [{ base: 10, id: id1 }] })),
    ).toMatchObject({ code: 'IOF_REQUIRED' });
    await useCase.execute({ accessibleOwners: owners, items: [{ accept: true, id: id1 }] });

    expect(repository.confirmAmounts).toHaveBeenCalledTimes(1);
  });
});
