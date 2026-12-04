import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';

import { mocks, setup } from './index.mocks';

describe('ConfirmTransactionAmountUseCase', () => {
  it('SHOULD set the real value, clear the estimate and keep the local data (only value and flag are written)', async () => {
    const result = await setup.execute(mocks.input);

    expect(mocks.transactionRepository.updateTransaction).toHaveBeenCalledWith({
      amountEstimated: false,
      id: mocks.input.id,
      value: 24810,
    });
    expect(result.transaction).toBe(mocks.confirmed);
    expect(result.invoiceData).toBeDefined();
  });

  it('SHOULD answer 422 NOT_ESTIMATED for a row that is not estimated AND write nothing', async () => {
    mocks.transactionRepository.findTransactionScalarsById.mockResolvedValue({
      ...mocks.estimated,
      amountEstimated: false,
    });

    await expect(setup.execute(mocks.input)).rejects.toThrow(UnprocessableEntityException);
    expect(mocks.transactionRepository.updateTransaction).not.toHaveBeenCalled();
  });

  it('SHOULD answer 404 for a missing row or an owner the caller cannot read', async () => {
    await expect(setup.execute({ ...mocks.input, accessibleOwners: [] })).rejects.toThrow(
      NotFoundException,
    );

    mocks.transactionRepository.findTransactionScalarsById.mockResolvedValue(undefined);

    await expect(setup.execute(mocks.input)).rejects.toThrow(NotFoundException);
  });

  it('SHOULD refuse a value that is not a positive integer', async () => {
    await expect(setup.execute({ ...mocks.input, value: 0 })).rejects.toThrow();
  });
});
