import { NotFoundException } from '@nestjs/common';

import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup } from './index.mocks';

describe('execute', () => {
  it('SHOULD set the default account AND clear the card', async () => {
    const result = await setup.execute({
      defaultAccountId: 'account-1',
      id: 'token-1',
      userId: 'user-1',
    });

    expect(result).toBe(mocks.token);
    expect(mocks.tokenRepository.updateToken).toHaveBeenCalledWith('token-1', 'user-1', {
      defaultAccountId: 'account-1',
      defaultCreditCardId: null,
      name: undefined,
    });
  });

  it('SHOULD clear the destination with null', async () => {
    await setup.execute({ defaultAccountId: null, id: 'token-1', userId: 'user-1' });

    expect(mocks.tokenRepository.updateToken).toHaveBeenCalledWith('token-1', 'user-1', {
      defaultAccountId: null,
      defaultCreditCardId: null,
      name: undefined,
    });
  });

  it('SHOULD keep the destination when only the name changes', async () => {
    await setup.execute({ id: 'token-1', name: '  Wallet ', userId: 'user-1' });

    expect(mocks.tokenRepository.updateToken).toHaveBeenCalledWith('token-1', 'user-1', {
      defaultAccountId: undefined,
      defaultCreditCardId: undefined,
      name: 'Wallet',
    });
  });

  it('SHOULD refuse an account AND a card together', async () => {
    await expect(
      setup.execute({
        defaultAccountId: 'account-1',
        defaultCreditCardId: 'card-1',
        id: 'token-1',
        userId: 'user-1',
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('SHOULD answer 404 when the token is missing, revoked or foreign', async () => {
    mocks.tokenRepository.updateToken.mockResolvedValue(undefined);

    await expect(setup.execute({ id: 'token-1', userId: 'user-1' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
