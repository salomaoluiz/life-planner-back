import { NotFoundException } from '@nestjs/common';

import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup } from './index.mocks';

beforeEach(() => jest.useFakeTimers().setSystemTime(new Date('2026-12-17T12:00:00.000Z')));
afterEach(() => jest.useRealTimers());

it('SHOULD revoke the token of the user AND return it', async () => {
  await expect(setup.execute({ id: 'token-1', userId: 'user-1' })).resolves.toBe(mocks.token);
  expect(mocks.tokenRepository.revokeToken).toHaveBeenCalledWith(
    'token-1',
    'user-1',
    new Date('2026-12-17T12:00:00.000Z'),
  );
});

it('SHOULD answer 404 WHEN the token is missing or belongs to another user', async () => {
  mocks.tokenRepository.revokeToken.mockResolvedValueOnce(undefined);

  await expect(setup.execute({ id: 'token-1', userId: 'user-1' })).rejects.toBeInstanceOf(
    NotFoundException,
  );
});

it('SHOULD reject an invalid input', async () => {
  await expect(setup.execute({} as never)).rejects.toThrow(ValidationError);
});
