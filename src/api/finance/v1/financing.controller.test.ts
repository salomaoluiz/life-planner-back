import { PATH_METADATA, VERSION_METADATA } from '@nestjs/common/constants';

import { ValidationError } from '@shared/domain/error/ValidationError';

import { FinancingController } from './financing.controller';
import { mocks, setup } from './financing.controller.mocks';

const form = {
  accountId: '3e6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d',
  categoryId: '4f6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d',
  installments: 25,
  name: 'Car',
  owner: 'USER' as const,
  ownerId: mocks.userId,
  paymentDay: 5,
  principal: 4000000,
  rateUnit: 'MONTH' as const,
  rateValue: 1.49,
  startMonth: '2027-01',
};

it('SHOULD be served at /finance/financings under URI version 1', () => {
  expect(Reflect.getMetadata(PATH_METADATA, FinancingController)).toBe('finance/financings');
  expect(Reflect.getMetadata(VERSION_METADATA, FinancingController)).toBe('1');
});

describe('reads', () => {
  it('SHOULD list with the owners, the status AND the client context', async () => {
    await expect(
      setup.findAll(mocks.request, {
        locale: 'en-US',
        ownerId: mocks.userId,
        status: 'PAID_OFF',
        today: '2027-01-15',
      }),
    ).resolves.toBe(mocks.result);

    expect(mocks.service.findAll).toHaveBeenCalledWith(
      mocks.userId,
      { ownerIds: [mocks.userId], status: 'PAID_OFF' },
      { locale: 'en-US', today: '2027-01-15' },
    );
  });

  it('SHOULD refuse an unknown status AND a bad id', async () => {
    await expect(setup.findAll(mocks.request, { status: 'NOPE' })).rejects.toThrow(ValidationError);
    await expect(setup.findAll(mocks.request, { ownerId: 'abc' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD read one financing AND its history page', async () => {
    await setup.findById(mocks.request, mocks.id, { today: '2027-01-15' });
    await setup.history(mocks.request, mocks.id, { cursor: '30', today: '2027-01-15' });

    expect(mocks.service.findById).toHaveBeenCalledWith(
      mocks.userId,
      mocks.id,
      expect.objectContaining({ today: '2027-01-15' }),
    );
    expect(mocks.service.history).toHaveBeenCalledWith(
      mocks.userId,
      mocks.id,
      '30',
      expect.objectContaining({ locale: 'pt-BR' }),
    );
  });
});

describe('writes', () => {
  it('SHOULD validate and forward a create, a preview AND an update', async () => {
    await setup.create(mocks.request, form as never, {});
    await setup.preview(mocks.request, form as never, {});
    await setup.update(mocks.request, mocks.id, { name: 'New' } as never, {});

    expect(mocks.service.create).toHaveBeenCalledWith(mocks.userId, form, expect.anything());
    expect(mocks.service.preview).toHaveBeenCalledTimes(1);
    expect(mocks.service.update).toHaveBeenCalledWith(
      mocks.userId,
      mocks.id,
      { name: 'New' },
      expect.anything(),
    );
    await expect(setup.create(mocks.request, { ...form, extra: 1 } as never, {})).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD forward the actions AND the deletes', async () => {
    await setup.amortize(mocks.request, mocks.id, { amount: 1000, date: '2027-01-10' }, {});
    await setup.adjustBalance(mocks.request, mocks.id, { balance: 5, date: '2027-01-10' }, {});
    await setup.changeTerm(mocks.request, mocks.id, { installments: 10 }, {});
    await setup.simulate(mocks.request, mocks.id, { amount: 1000 }, {});
    await setup.delete(mocks.request, mocks.id, {});
    await setup.deleteEvent(mocks.request, mocks.id, mocks.eventId, {});

    expect(mocks.service.amortize).toHaveBeenCalledTimes(1);
    expect(mocks.service.adjustBalance).toHaveBeenCalledTimes(1);
    expect(mocks.service.changeTerm).toHaveBeenCalledTimes(1);
    expect(mocks.service.simulate).toHaveBeenCalledTimes(1);
    expect(mocks.service.delete).toHaveBeenCalledWith(mocks.userId, mocks.id, expect.anything());
    expect(mocks.service.deleteEvent).toHaveBeenCalledWith(
      mocks.userId,
      mocks.id,
      mocks.eventId,
      expect.anything(),
    );
    await expect(
      setup.changeTerm(mocks.request, mocks.id, { installments: 'x' } as never, {}),
    ).rejects.toThrow(ValidationError);
  });
});

describe('fixed installment (spec 171)', () => {
  it('SHOULD forward installmentAmount on create, preview AND term change', async () => {
    const fixed = { ...form, installmentAmount: 300000, installments: undefined };

    await setup.create(mocks.request, fixed as never, {});
    await setup.preview(mocks.request, fixed as never, {});
    await setup.changeTerm(mocks.request, mocks.id, { installmentAmount: 350000 }, {});
    await setup.changeTerm(mocks.request, mocks.id, { monthlyAmortization: 150000 }, {});

    expect(mocks.service.create).toHaveBeenLastCalledWith(
      mocks.userId,
      expect.objectContaining({ installmentAmount: 300000 }),
      expect.anything(),
    );
    expect(mocks.service.changeTerm).toHaveBeenCalledWith(
      mocks.userId,
      mocks.id,
      { installmentAmount: 350000 },
      expect.anything(),
    );
  });

  it('SHOULD refuse a non-integer amount AND an unknown term field', async () => {
    await expect(
      setup.changeTerm(mocks.request, mocks.id, { installmentAmount: 1.5 } as never, {}),
    ).rejects.toThrow(ValidationError);
    await expect(
      setup.changeTerm(mocks.request, mocks.id, { amount: 1 } as never, {}),
    ).rejects.toThrow(ValidationError);
  });
});
