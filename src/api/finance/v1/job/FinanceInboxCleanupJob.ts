import { Inject, Injectable, OnModuleInit } from '@nestjs/common';

import { CleanupInboxUseCase } from '@finance/application/use-case/CleanupInboxUseCase';
import { Database } from '@shared/infra/db/Database';
import { EnvService } from '@shared/infra/env/env.service';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { IScheduler } from '@shared/infra/scheduler/types';

export const FINANCE_INBOX_CLEANUP_NAME = 'finance-inbox-cleanup';
// One advisory lock, so two API instances never purge at the same time.
export const FINANCE_INBOX_CLEANUP_LOCK_KEY = 165001;
// Spec 165 FR 3: RECORDED/DISCARDED items are deleted 30 days after the change, every day at 03:30 UTC.
export const FINANCE_INBOX_CLEANUP_CRON = '0 30 3 * * *';

@Injectable()
export class FinanceInboxCleanupJob implements OnModuleInit {
  constructor(
    @Inject('IScheduler') private readonly scheduler: IScheduler,
    @Inject('ILogger') private readonly logger: ILogger,
    private readonly env: EnvService,
    private readonly database: Database,
    private readonly cleanupInboxUseCase: CleanupInboxUseCase,
  ) {}

  onModuleInit(): void {
    if (!this.env.financeInboxCleanupJobEnabled) {
      this.logger.log(LogLevel.INFO, 'Finance inbox cleanup job is disabled', {
        module: 'FinanceInboxCleanupJob',
      });

      return;
    }

    this.scheduler.cron(FINANCE_INBOX_CLEANUP_NAME, FINANCE_INBOX_CLEANUP_CRON, 'UTC', async () => {
      const ran = await this.database.withAdvisoryLock(FINANCE_INBOX_CLEANUP_LOCK_KEY, async () => {
        const deleted = await this.cleanupInboxUseCase.execute({});

        this.logger.log(LogLevel.INFO, 'Finance inbox cleanup ran', {
          deleted,
          module: 'FinanceInboxCleanupJob',
        });
      });

      if (!ran) {
        this.logger.log(
          LogLevel.INFO,
          'Finance inbox cleanup skipped: another instance holds the lock',
          {
            module: 'FinanceInboxCleanupJob',
          },
        );
      }
    });
  }
}
