import { setup, spies } from './index.mocks';

describe('execute', () => {
  it('SHOULD read the rows of a page in one call', async () => {
    spies.findRows.mockResolvedValue([{ id: 'row-1' }]);

    await expect(setup.execute({ ids: ['row-1'] })).resolves.toEqual([{ id: 'row-1' }]);
    expect(spies.findRows).toHaveBeenCalledWith(['row-1']);
  });
});
