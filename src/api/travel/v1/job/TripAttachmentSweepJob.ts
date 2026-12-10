import { Inject, Injectable, OnModuleInit } from '@nestjs/common';

import { Database } from '@shared/infra/db/Database';
import { EnvService } from '@shared/infra/env/env.service';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { IScheduler } from '@shared/infra/scheduler/types';
import { SweepTripAttachmentFilesUseCase } from '@travel/application/use-case/SweepTripAttachmentFilesUseCase';

export const TRIP_ATTACHMENT_SWEEP_NAME = 'trip-attachment-sweep';
export const TRIP_ATTACHMENT_SWEEP_LOCK_KEY = 152001;

// Spec 152 FR 18: daily at 04:00 São Paulo, one advisory lock for the run, off with `FILE_SWEEP_JOB_ENABLED=false`.
@Injectable()
export class TripAttachmentSweepJob implements OnModuleInit {
  constructor(
    @Inject('IScheduler') private readonly scheduler: IScheduler,
    @Inject('ILogger') private readonly logger: ILogger,
    private readonly env: EnvService,
    private readonly database: Database,
    private readonly sweep: SweepTripAttachmentFilesUseCase,
  ) {}

  onModuleInit(): void {
    if (!this.env.fileSweepJobEnabled) {
      this.logger.log(LogLevel.INFO, 'Attachment sweep job is disabled', {
        module: 'TripAttachmentSweepJob',
      });

      return;
    }

    this.scheduler.cron(
      TRIP_ATTACHMENT_SWEEP_NAME,
      '0 0 4 * * *',
      'America/Sao_Paulo',
      async () => {
        const ran = await this.database.withAdvisoryLock(
          TRIP_ATTACHMENT_SWEEP_LOCK_KEY,
          async () => {
            const { deleted } = await this.sweep.execute();

            this.logger.log(LogLevel.INFO, 'Attachment sweep finished', {
              deleted,
              module: 'TripAttachmentSweepJob',
            });
          },
        );

        if (!ran) {
          this.logger.log(
            LogLevel.INFO,
            'Attachment sweep skipped: another instance holds the lock',
            {
              module: 'TripAttachmentSweepJob',
            },
          );
        }
      },
    );
  }
}
