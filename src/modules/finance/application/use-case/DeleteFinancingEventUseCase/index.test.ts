import { NotFoundException } from '@nestjs/common';

import { buildEvent } from '@finance/domain/entity/mocks/FinancingEntity.fixture';

import { owners, repositories, setup, TODAY } from './index.mocks';

const input = { accessibleOwners: owners, eventId: 'event-1', id: 'financing-1', today: TODAY };

it('SHOULD delete a balance adjustment or a term change AND sync (AC 11 undo)', async () => {
  repositories.financing.findFinancingEventById.mockResolvedValue(buildEvent());

  await setup.execute(input);

  expect(repositories.financing.deleteFinancingEvent).toHaveBeenCalledWith('event-1');
  expect(repositories.state.sync).toHaveBeenCalled();
});

it('SHOULD answer USE_TRANSACTION_DELETE for an extra payment', async () => {
  repositories.financing.findFinancingEventById.mockResolvedValue(
    buildEvent({ kind: 'EXTRA_PAYMENT' }),
  );

  await expect(setup.execute(input)).rejects.toMatchObject({
    response: { code: 'USE_TRANSACTION_DELETE' },
  });
  expect(repositories.financing.deleteFinancingEvent).not.toHaveBeenCalled();
});

it('SHOULD answer 404 for an event of another financing or a missing one', async () => {
  repositories.financing.findFinancingEventById.mockResolvedValue(
    buildEvent({ financingId: 'other' }),
  );
  await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);

  repositories.financing.findFinancingEventById.mockResolvedValue(undefined);
  await expect(setup.execute(input)).rejects.toBeInstanceOf(NotFoundException);
});

it('SHOULD delete a payment change AND sync (spec 171 AC 8 undo)', async () => {
  repositories.financing.findFinancingEventById.mockResolvedValue(
    buildEvent({ installmentAmount: 350000, installments: null, kind: 'PAYMENT_CHANGE' }),
  );

  await setup.execute(input);

  expect(repositories.financing.deleteFinancingEvent).toHaveBeenCalledWith('event-1');
  expect(repositories.state.sync).toHaveBeenCalled();
});
