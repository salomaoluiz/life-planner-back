import { ValidationError } from '@shared/domain/error/ValidationError';

import { INBOX_RETENTION_DAYS } from './index';
import { mocks, setup } from './index.mocks';

it('SHOULD delete the closed items older than 30 days of the given now AND return the count (spec 165 FR 3)', async () => {
  const now = new Date('2026-12-31T12:00:00.000Z');

  await expect(setup.execute({ now })).resolves.toBe(4);
  expect(mocks.inboxRepository.deleteClosedInboxItems).toHaveBeenCalledWith(
    new Date(now.getTime() - INBOX_RETENTION_DAYS * 86_400_000),
  );
  expect(mocks.inboxRepository.deleteClosedInboxItems.mock.calls[0][0].toISOString()).toBe(
    '2026-12-01T12:00:00.000Z',
  );
});

it('SHOULD default to the current time WHEN now is not sent', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-31T00:00:00.000Z') });

  await setup.execute({});
  await setup.execute();

  expect(mocks.inboxRepository.deleteClosedInboxItems).toHaveBeenCalledWith(
    new Date('2026-12-01T00:00:00.000Z'),
  );
  jest.useRealTimers();
});

it('SHOULD reject an invalid input', async () => {
  await expect(setup.execute({ now: 'today' } as never)).rejects.toThrow(ValidationError);
  expect(mocks.inboxRepository.deleteClosedInboxItems).not.toHaveBeenCalled();
});
