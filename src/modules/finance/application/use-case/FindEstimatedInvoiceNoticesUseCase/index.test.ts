import { FindEstimatedInvoiceNoticesUseCase } from './index';

it('SHOULD ask the repository for the groups of the users of the run', async () => {
  const repository = { findEstimatedInvoiceNotices: jest.fn().mockResolvedValue(['x']) };
  const useCase = new FindEstimatedInvoiceNoticesUseCase(repository as never);

  expect(await useCase.execute({ userIds: ['u1'] })).toEqual(['x']);
  expect(repository.findEstimatedInvoiceNotices).toHaveBeenCalledWith(['u1']);
});
