import { Inject } from '@nestjs/common';

import { UseCase } from '@shared/application/use-case/types';
import { EnvService } from '@shared/infra/env/env.service';
import { IFileStorage } from '@shared/infra/storage/types';
import { ITripBookingAttachmentRepository } from '@travel/domain/repository';

const PREFIX = 'travel/bookings/';
const BATCH = 1000;

// Spec 152 FR 18: removes the stored keys that have no row and are older than the grace period (an upload sits between
// the storage write and the insert). Keys are read in batches of 1,000.
export class SweepTripAttachmentFilesUseCase implements UseCase<{ deleted: number }> {
  constructor(
    @Inject('IFileStorage') private readonly storage: IFileStorage,
    @Inject('ITripBookingAttachmentRepository')
    private readonly attachments: ITripBookingAttachmentRepository,
    private readonly env: EnvService,
  ) {}

  async execute(now: Date = new Date()): Promise<{ deleted: number }> {
    const limit = now.getTime() - this.env.fileSweepGraceMinutes * 60_000;
    let batch: string[] = [];
    let deleted = 0;

    for await (const file of this.storage.list(PREFIX)) {
      if (file.modifiedAt.getTime() <= limit) {
        batch.push(file.key);
      }

      if (batch.length >= BATCH) {
        deleted += await this.removeOrphans(batch);
        batch = [];
      }
    }

    return { deleted: deleted + (await this.removeOrphans(batch)) };
  }

  private async removeOrphans(keys: string[]): Promise<number> {
    if (keys.length === 0) {
      return 0;
    }

    const existing = await this.attachments.findExistingStorageKeys(keys);
    const orphans = keys.filter((key) => !existing.has(key));

    await Promise.all(orphans.map(async (key) => this.storage.delete(key)));

    return orphans.length;
  }
}
