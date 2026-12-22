import { Inject, Injectable, OnModuleInit } from '@nestjs/common';

import { resolveFinancingContext } from '@api/finance/v1/financing.service';
import { MaterializeFinancingItemsUseCase } from '@finance/application/use-case/MaterializeFinancingItemsUseCase';
import { Database } from '@shared/infra/db/Database';
import { EnvService } from '@shared/infra/env/env.service';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { IScheduler } from '@shared/infra/scheduler/types';

export const FINANCING_INSTALLMENTS_NAME = 'finance-financing-installments';
// One advisory lock, so two API instances never create the items at the same time.
export const FINANCING_INSTALLMENTS_LOCK_KEY = 167001;
// Spec 167 FR 14: day 1 of every month at 00:10, São Paulo.
export const FINANCING_INSTALLMENTS_CRON = '0 10 0 1 * *';
export const FINANCING_INSTALLMENTS_TIME_ZONE = 'America/Sao_Paulo';

@Injectable()
export class FinancingInstallmentsJob implements OnModuleInit {
  constructor(
    @Inject('IScheduler') private readonly scheduler: IScheduler,
    @Inject('ILogger') private readonly logger: ILogger,
    private readonly env: EnvService,
    private readonly database: Database,
    private readonly materializeFinancingItemsUseCase: MaterializeFinancingItemsUseCase,
  ) {}

  onModuleInit(): void {
    if (!this.env.financeFinancingJobEnabled) {
      this.logger.log(LogLevel.INFO, 'Financing installments job is disabled', {
        module: 'FinancingInstallmentsJob',
      });

      return;
    }

    this.scheduler.cron(
      FINANCING_INSTALLMENTS_NAME,
      FINANCING_INSTALLMENTS_CRON,
      FINANCING_INSTALLMENTS_TIME_ZONE,
      async () => {
        const ran = await this.database.withAdvisoryLock(
          FINANCING_INSTALLMENTS_LOCK_KEY,
          async () => {
            const created = await this.materializeFinancingItemsUseCase.execute({
              today: resolveFinancingContext({}).today,
            });

            this.logger.log(LogLevel.INFO, 'Financing installments job ran', {
              created,
              module: 'FinancingInstallmentsJob',
            });
          },
        );

        if (!ran) {
          this.logger.log(
            LogLevel.INFO,
            'Financing installments job skipped: another instance holds the lock',
            { module: 'FinancingInstallmentsJob' },
          );
        }
      },
    );
  }
}
