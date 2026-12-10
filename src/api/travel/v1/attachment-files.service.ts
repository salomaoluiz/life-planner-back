import { Inject, Injectable } from '@nestjs/common';

import { Database } from '@shared/infra/db/Database';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { IFileStorage } from '@shared/infra/storage/types';
import { RemoveOrphanFilesUseCase } from '@travel/application/use-case/RemoveOrphanFilesUseCase';

// Retries after the request: the write route commits when it returns, so the first look comes a moment later.
export const REMOVE_DELAYS_MS = [250, 2000, 10000];

// Spec 152 FR 18: file deletes that follow a database change.
@Injectable()
export class AttachmentFilesService {
  constructor(
    private readonly removeOrphanFilesUseCase: RemoveOrphanFilesUseCase,
    @Inject('IFileStorage') private readonly storage: IFileStorage,
    @Inject('ILogger') private readonly logger: ILogger,
    private readonly database: Database,
  ) {}

  // The row never existed (the commit failed): the keys are deleted at once, best effort.
  async discard(keys: string[]): Promise<void> {
    await Promise.all(
      keys.map(async (key) =>
        this.storage.delete(key).catch((error: unknown) => this.logFailure(error)),
      ),
    );
  }

  // The rows are deleted: removes the keys after the commit (a key still referenced is never deleted; the sweep takes
  // what is left).
  private logFailure(error: unknown): void {
    this.logger.log(LogLevel.WARN, 'Attachment file delete failed; the sweep will retry', {
      message: error instanceof Error ? error.message : 'unknown',
      module: 'AttachmentFilesService',
    });
  }

  removeAfterCommit(keys: string[]): void {
    if (keys.length === 0) {
      return;
    }

    REMOVE_DELAYS_MS.forEach((delay, attempt) => {
      const timer = setTimeout(() => {
        // The timer inherits the transaction of the request that created it: read outside of it.
        this.database
          .runDetached(async () => this.removeOrphanFilesUseCase.execute({ keys }))
          .catch((error: unknown) => {
            if (attempt === REMOVE_DELAYS_MS.length - 1) {
              this.logFailure(error);
            }
          });
      }, delay);

      timer.unref();
    });
  }
}
