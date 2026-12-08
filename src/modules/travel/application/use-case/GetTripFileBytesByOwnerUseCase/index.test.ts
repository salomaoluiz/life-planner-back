import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { attachmentRepositorySpies } from '@travel/domain/entity/mocks/attachment.fixture';

import { GetTripFileBytesByOwnerUseCase } from './index';

const attachments = attachmentRepositorySpies();
const setup = new GetTripFileBytesByOwnerUseCase(attachments as never);

describe('GetTripFileBytesByOwnerUseCase', () => {
  it('SHOULD answer the bytes of the owner', async () => {
    attachments.bytesByOwner.mockResolvedValue(1234);

    await expect(setup.execute({ owner: OwnerType.FAMILY, ownerId: 'fam-1' })).resolves.toBe(1234);
    expect(attachments.bytesByOwner).toHaveBeenCalledWith(OwnerType.FAMILY, 'fam-1');
  });
});
