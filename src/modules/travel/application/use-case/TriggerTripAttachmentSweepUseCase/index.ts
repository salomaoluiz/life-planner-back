import { Inject } from '@nestjs/common';

import { UseCase } from '@shared/application/use-case/types';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { SweepTripAttachmentFilesUseCase } from '@travel/application/use-case/SweepTripAttachmentFilesUseCase';

// Spec 152 FR 18: account and family deletion do not collect keys; they start one sweep run in the background after
// the commit. Returns at once; a failing run is logged and the nightly job tries again.
export class TriggerTripAttachmentSweepUseCase implements UseCase<void> {
  constructor(
    private readonly sweep: SweepTripAttachmentFilesUseCase,
    @Inject('ILogger') private readonly logger: ILogger,
  ) {}

  async execute(): Promise<void> {
    void this.sweep.execute().catch((error: unknown) => {
      this.logger.log(LogLevel.WARN, 'Attachment sweep failed', {
        message: error instanceof Error ? error.message : 'unknown',
        module: 'TriggerTripAttachmentSweepUseCase',
      });
    });
  }
}
