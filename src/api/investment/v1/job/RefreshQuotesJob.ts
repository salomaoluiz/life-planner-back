import { Inject, Injectable, OnModuleInit } from '@nestjs/common';

import { RefreshTrackedQuotesUseCase } from '@investment/application/use-case/RefreshTrackedQuotesUseCase';
import { EnvService } from '@shared/infra/env/env.service';
import { ILogger, LogLevel } from '@shared/infra/logger/types';
import { IScheduler } from '@shared/infra/scheduler/types';

const SAO_PAULO = 'America/Sao_Paulo';
const NEW_YORK = 'America/New_York';

interface Schedule {
  closeRun: boolean;
  cron: string;
  name: string;
  target: 'B3' | 'FX' | 'US';
  timeZone: string;
}

// Spec 104 FR 6, weekdays only. Spec 132 FR 7: B3 and FX run at 11:05, 13:05 and 15:05 plus the close run (18:30);
// US keeps its hourly runs.
export const SCHEDULES: Schedule[] = [
  {
    closeRun: false,
    cron: '0 5 11,13,15 * * 1-5',
    name: 'quotes-b3-intraday',
    target: 'B3',
    timeZone: SAO_PAULO,
  },
  {
    closeRun: true,
    cron: '0 30 18 * * 1-5',
    name: 'quotes-b3-close',
    target: 'B3',
    timeZone: SAO_PAULO,
  },
  {
    closeRun: false,
    cron: '0 5 10-16 * * 1-5',
    name: 'quotes-us-hourly',
    target: 'US',
    timeZone: NEW_YORK,
  },
  {
    closeRun: true,
    cron: '0 45 16 * * 1-5',
    name: 'quotes-us-close',
    target: 'US',
    timeZone: NEW_YORK,
  },
  {
    closeRun: false,
    cron: '0 5 11,13,15 * * 1-5',
    name: 'quotes-fx-intraday',
    target: 'FX',
    timeZone: SAO_PAULO,
  },
  {
    closeRun: true,
    cron: '0 30 18 * * 1-5',
    name: 'quotes-fx-close',
    target: 'FX',
    timeZone: SAO_PAULO,
  },
];

// The only path that calls the quote APIs on its own. `INVESTMENT_QUOTES_JOB_ENABLED=false` turns it off.
// `INVESTMENT_QUOTES_MIN_INTERVAL_MS` skips a tick when the same target ran less than that ago (approximate, in
// memory: resets on restart; the map is bounded by the three targets, so it cannot grow).
@Injectable()
export class RefreshQuotesJob implements OnModuleInit {
  private readonly lastRunAt = new Map<Schedule['target'], number>();

  constructor(
    @Inject('IScheduler') private readonly scheduler: IScheduler,
    @Inject('ILogger') private readonly logger: ILogger,
    private readonly env: EnvService,
    private readonly refresh: RefreshTrackedQuotesUseCase,
  ) {}

  private isTooSoon(schedule: Schedule): boolean {
    const last = this.lastRunAt.get(schedule.target);

    return last !== undefined && Date.now() - last < this.env.investmentQuotesMinIntervalMs;
  }

  onModuleInit(): void {
    if (!this.env.investmentQuotesJobEnabled) {
      this.logger.log(LogLevel.INFO, 'Investment quotes job is disabled', {
        module: 'RefreshQuotesJob',
      });

      return;
    }

    for (const schedule of SCHEDULES) {
      this.scheduler.cron(schedule.name, schedule.cron, schedule.timeZone, async () => {
        if (this.isTooSoon(schedule)) {
          this.logger.log(
            LogLevel.INFO,
            'Investment quotes run skipped: minimum interval not elapsed',
            {
              module: 'RefreshQuotesJob',
              schedule: schedule.name,
            },
          );

          return;
        }

        this.lastRunAt.set(schedule.target, Date.now());
        await this.refresh.execute({ closeRun: schedule.closeRun, target: schedule.target });
      });
    }
  }
}
