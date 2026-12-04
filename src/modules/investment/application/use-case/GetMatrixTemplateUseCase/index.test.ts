import { GetMatrixTemplateUseCase } from './index';

describe('GetMatrixTemplateUseCase', () => {
  it('SHOULD return the suggested groups in the locale AND refuse an unknown locale', async () => {
    const useCase = new GetMatrixTemplateUseCase();
    const items = await useCase.execute({ locale: 'en-US' });

    expect(items).toHaveLength(7);
    expect(items[0]?.name).toBe('Brick REITs');
    await expect(useCase.execute({ locale: 'fr' as never })).rejects.toMatchObject({ status: 400 });
  });
});
