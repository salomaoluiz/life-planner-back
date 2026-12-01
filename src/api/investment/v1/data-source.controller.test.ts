import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup } from './data-source.controller.mocks';

describe('DataSourceController', () => {
  it('SHOULD read the data sources of the caller', async () => {
    expect(await setup.get(mocks.request)).toBe(mocks.result);
    expect(mocks.service.get).toHaveBeenCalledWith(mocks.userId);
  });

  it('SHOULD test the provider of the path', async () => {
    expect(await setup.test(mocks.request, { provider: 'PTAX' })).toBe(mocks.result);
    expect(mocks.service.test).toHaveBeenCalledWith(mocks.userId, 'PTAX');
  });

  it('SHOULD answer 400 for an unknown provider', async () => {
    await expect(setup.test(mocks.request, { provider: 'NOPE' })).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(mocks.service.test).not.toHaveBeenCalled();
  });
});
