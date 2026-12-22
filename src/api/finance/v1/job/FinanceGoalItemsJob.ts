import { Inject, Injectable, OnModuleInit } from '@nestjs/common';

import { saoPauloToday } from '@finance/application/service/SaoPauloToday';
import { MaterializeGoalItemsUseCase } from '@finance/application/use-case/MaterializeGoalItemsUseCase';
import { Database } from '@shared/infra/db/Database';
import { EnvService } from '@shared/infra/env/env.service';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { IScheduler } from '@shared/infra/scheduler/types';

export const FINANCE_GOAL_ITEMS_NAME = 'finance-goal-items';
// One advisory lock, so two API instances never create the items at the same time.
export const FINANCE_GOAL_ITEMS_LOCK_KEY = 168001;
// spec 168 FR 15: day 1 of every month at 00:15, São Paulo.
export const FINANCE_GOAL_ITEMS_CRON = '0 15 0 1 * *';
export const FINANCE_GOAL_ITEMS_TIME_ZONE = 'America/Sao_Paulo';

@Injectable()
export class FinanceGoalItemsJob implements OnModuleInit {
  constructor(
    @Inject('IScheduler') private readonly scheduler: IScheduler,
    @Inject('ILogger') private readonly logger: ILogger,
    private readonly env: EnvService,
    private readonly database: Database,
    private readonly materializeGoalItemsUseCase: MaterializeGoalItemsUseCase,
  ) {}

  onModuleInit(): void {
    if (!this.env.financeGoalJobEnabled) {
      this.logger.log(LogLevel.INFO, 'Finance goal items job is disabled', {
        module: 'FinanceGoalItemsJob',
      });

      return;
    }

    this.scheduler.cron(
      FINANCE_GOAL_ITEMS_NAME,
      FINANCE_GOAL_ITEMS_CRON,
      FINANCE_GOAL_ITEMS_TIME_ZONE,
      async () => {
        const ran = await this.database.withAdvisoryLock(FINANCE_GOAL_ITEMS_LOCK_KEY, async () => {
          const { created } = await this.materializeGoalItemsUseCase.execute({
            today: saoPauloToday(),
          });

          this.logger.log(LogLevel.INFO, 'Finance goal items job ran', {
            created,
            module: 'FinanceGoalItemsJob',
          });
        });

        if (!ran) {
          this.logger.log(
            LogLevel.INFO,
            'Finance goal items job skipped: another instance holds the lock',
            { module: 'FinanceGoalItemsJob' },
          );
        }
      },
    );
  }
}
