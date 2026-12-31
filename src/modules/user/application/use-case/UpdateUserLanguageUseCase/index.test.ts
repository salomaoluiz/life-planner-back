import { NotFoundException } from '@nestjs/common';

import { mocks, setup } from './index.mocks';

describe('UpdateUserLanguageUseCase', () => {
  it('SHOULD save the language AND return it', async () => {
    const result = await setup.execute({ id: 'user-1', language: 'pt-BR' });

    expect(mocks.userRepository.updateLanguage).toHaveBeenCalledWith('user-1', 'pt-BR');
    expect(result).toEqual({ id: 'user-1', language: 'pt-BR' });
  });

  it('SHOULD throw NotFoundException WHEN the user does not exist', async () => {
    mocks.userRepository.existsById.mockResolvedValueOnce(false);

    await expect(setup.execute({ id: 'user-1', language: 'en-US' })).rejects.toThrow(
      NotFoundException,
    );
    expect(mocks.userRepository.updateLanguage).not.toHaveBeenCalled();
  });
});
