import { Inject } from '@nestjs/common';

import { UseCaseWithParams } from '@shared/application/use-case/types';
import { IFileStorage } from '@shared/infra/storage/types';
import { ITripBookingAttachmentRepository } from '@travel/domain/repository';

// Spec 152 FR 18: removes the stored keys of a row that was deleted. A key is deleted only when no row points to it, so
// a delete whose transaction did not commit never loses a file; what stays is left to the sweep.
export class RemoveOrphanFilesUseCase implements UseCaseWithParams<{ keys: string[] }, number> {
  constructor(
    @Inject('IFileStorage') private readonly storage: IFileStorage,
    @Inject('ITripBookingAttachmentRepository')
    private readonly attachments: ITripBookingAttachmentRepository,
  ) {}

  async execute(params: { keys: string[] }): Promise<number> {
    if (params.keys.length === 0) {
      return 0;
    }

    const existing = await this.attachments.findExistingStorageKeys(params.keys);
    const orphans = params.keys.filter((key) => !existing.has(key));

    await Promise.all(orphans.map(async (key) => this.storage.delete(key)));

    return orphans.length;
  }
}
