import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup } from './index.mocks';

it('SHOULD list every token of the user', async () => {
  await expect(setup.execute({ userId: 'user-1' })).resolves.toEqual([mocks.token]);
  expect(mocks.tokenRepository.findTokensByUser).toHaveBeenCalledWith('user-1');
});

it('SHOULD reject an invalid input', async () => {
  await expect(setup.execute({} as never)).rejects.toThrow(ValidationError);
});
