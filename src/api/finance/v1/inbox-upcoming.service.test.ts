import { ForbiddenException } from '@nestjs/common';

import { mocks, setup } from './inbox-upcoming.service.mocks';

it('SHOULD resolve the owners, default the language AND map the use case result', async () => {
  const result = await setup.findAll(mocks.userId, { months: 12, today: '2026-12-23' });

  expect(mocks.financeAccessService.resolve).toHaveBeenCalledWith(mocks.userId);
  expect(mocks.getUpcomingInboxItemsUseCase.execute).toHaveBeenCalledWith({
    accessibleOwners: mocks.accessibleOwners,
    locale: 'pt-BR',
    months: 12,
    originId: undefined,
    ownerIds: undefined,
    source: undefined,
    today: '2026-12-23',
  });
  expect(result).toEqual(mocks.result);
});

it('SHOULD forward locale, filters AND the owners of the query', async () => {
  const originId = mocks.userId;

  await setup.findAll(mocks.userId, {
    locale: 'en-US',
    months: 3,
    originId,
    ownerId: mocks.userId,
    source: 'REINVESTMENT',
    today: '2026-12-23',
  });

  expect(mocks.getUpcomingInboxItemsUseCase.execute).toHaveBeenCalledWith({
    accessibleOwners: mocks.accessibleOwners,
    locale: 'en-US',
    months: 3,
    originId,
    ownerIds: [mocks.userId],
    source: 'REINVESTMENT',
    today: '2026-12-23',
  });
});

it('SHOULD use the server day in Sao Paulo WHEN today is absent', async () => {
  await setup.findAll(mocks.userId, { months: 12 });

  expect(mocks.getUpcomingInboxItemsUseCase.execute).toHaveBeenCalledWith(
    expect.objectContaining({ today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }),
  );
});

it('403: SHOULD refuse an owner the caller cannot read AND read nothing', async () => {
  await expect(
    setup.findAll(mocks.userId, { months: 12, ownerId: '9b6a1e7c-3f4d-4b2a-8c9d-1e2f3a4b5c6d' }),
  ).rejects.toThrow(ForbiddenException);
  expect(mocks.getUpcomingInboxItemsUseCase.execute).not.toHaveBeenCalled();
});
