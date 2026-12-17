import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup } from './index.mocks';

it('SHOULD delete the tokens targeting the owner AND return the count', async () => {
  await expect(setup.execute({ owner: OwnerType.FAMILY, ownerId: 'family-1' })).resolves.toBe(2);
  expect(mocks.tokenRepository.deleteTokensByOwner).toHaveBeenCalledWith('FAMILY', 'family-1');
});

it('SHOULD reject an invalid input', async () => {
  await expect(setup.execute({} as never)).rejects.toThrow(ValidationError);
});
