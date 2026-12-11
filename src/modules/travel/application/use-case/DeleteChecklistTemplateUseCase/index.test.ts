import { archivedOwners, owners, setup, templateSpies } from './index.mocks';

describe('DeleteChecklistTemplateUseCase', () => {
  it('SHOULD delete the template', async () => {
    await setup.execute({ accessibleOwners: owners, id: 'tpl-1' });

    expect(templateSpies.deleteById).toHaveBeenCalledWith('tpl-1');
  });
  it('SHOULD refuse an archived family', async () => {
    await expect(
      setup.execute({ accessibleOwners: archivedOwners, id: 'tpl-1' }),
    ).rejects.toBeDefined();
    expect(templateSpies.deleteById).not.toHaveBeenCalled();
  });
});
