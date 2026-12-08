import { attachmentRepositorySpies } from '@travel/domain/entity/mocks/attachment.fixture';

import { RemoveOrphanFilesUseCase } from './index';

const attachments = attachmentRepositorySpies();
const storage = { delete: jest.fn() };
const setup = new RemoveOrphanFilesUseCase(storage as never, attachments as never);

beforeEach(() => jest.clearAllMocks());

describe('RemoveOrphanFilesUseCase', () => {
  it('SHOULD delete only the keys that no row points to', async () => {
    attachments.findExistingStorageKeys.mockResolvedValue(new Set(['still-there']));

    await expect(setup.execute({ keys: ['gone', 'still-there'] })).resolves.toBe(1);
    expect(storage.delete).toHaveBeenCalledTimes(1);
    expect(storage.delete).toHaveBeenCalledWith('gone');
  });

  it('SHOULD do nothing for no keys', async () => {
    await expect(setup.execute({ keys: [] })).resolves.toBe(0);
    expect(attachments.findExistingStorageKeys).not.toHaveBeenCalled();
  });
});
