import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { errors, mocks, setup } from './api-token-auth.service.mocks';

it('SHOULD authenticate a personal token AND map the scope to the shared guard value', async () => {
  await expect(setup.authenticate('lpt_token')).resolves.toEqual({
    id: 'token-1',
    owner: OwnerType.USER,
    ownerId: 'user-1',
    scope: 'FINANCE_INBOX_CREATE',
    userId: 'user-1',
  });
  expect(mocks.authenticateApiTokenUseCase.execute).toHaveBeenCalledWith({ token: 'lpt_token' });
  expect(mocks.getUserFamilyAccessUseCase.execute).not.toHaveBeenCalled();
});

it('SHOULD refuse a personal token whose owner id is not the user', async () => {
  mocks.authenticateApiTokenUseCase.execute.mockResolvedValueOnce({
    ...mocks.claims,
    ownerId: 'someone-else',
  });

  await expect(setup.authenticate('lpt_token')).rejects.toBeInstanceOf(errors.ForbiddenException);
});

it('SHOULD accept a family token while the user still belongs to the family (archived included)', async () => {
  mocks.authenticateApiTokenUseCase.execute.mockResolvedValueOnce({
    ...mocks.claims,
    owner: OwnerType.FAMILY,
    ownerId: 'family-2',
  });

  await expect(setup.authenticate('lpt_token')).resolves.toMatchObject({
    owner: OwnerType.FAMILY,
    ownerId: 'family-2',
  });
  expect(mocks.getUserFamilyAccessUseCase.execute).toHaveBeenCalledWith('user-1');
});

it('SHOULD answer 403 WHEN the user left the family', async () => {
  mocks.authenticateApiTokenUseCase.execute.mockResolvedValueOnce({
    ...mocks.claims,
    owner: OwnerType.FAMILY,
    ownerId: 'family-gone',
  });

  await expect(setup.authenticate('lpt_token')).rejects.toBeInstanceOf(errors.ForbiddenException);
});

it('SHOULD propagate the 401 of the use case', async () => {
  mocks.authenticateApiTokenUseCase.execute.mockRejectedValueOnce(
    new errors.UnauthorizedException(),
  );

  await expect(setup.authenticate('lpt_token')).rejects.toBeInstanceOf(
    errors.UnauthorizedException,
  );
});
