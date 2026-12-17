import { Inject, Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';

import { FindReinvestmentSettingsUseCase } from '@finance/application/use-case/FindReinvestmentSettingsUseCase';
import { SyncReinvestmentUseCase } from '@finance/application/use-case/SyncReinvestmentUseCase';
import { GetReinvestmentTotalsUseCase } from '@investment/application/use-case/GetReinvestmentTotalsUseCase';
import { IReinvestmentSync, ReinvestmentSyncParams } from '@investment/domain/repository';
import { GetNotificationLocaleUseCase } from '@notification/application/use-case/GetNotificationLocaleUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

// Spec 165 FR 15: the aggregation of the API layer (investment never imports finance). Investment incomes call this
// port inside their write transaction: settings off short-circuits after one read (no totals, no locale, no sync);
// otherwise the received-income totals of the affected months are read (grouped query + batched FX) and the finance
// sync recalculates each month in the same transaction.
// `GetReinvestmentTotalsUseCase` depends on the income repository, which depends on the income datasource that
// injects this port: resolved lazily through ModuleRef to keep the DI graph acyclic.
@Injectable()
export class ReinvestmentSyncService implements IReinvestmentSync {
  constructor(
    @Inject(FindReinvestmentSettingsUseCase)
    private readonly findSettingsUseCase: FindReinvestmentSettingsUseCase,
    @Inject(SyncReinvestmentUseCase)
    private readonly syncUseCase: SyncReinvestmentUseCase,
    @Inject(GetNotificationLocaleUseCase)
    private readonly getLocaleUseCase: GetNotificationLocaleUseCase,
    private readonly moduleRef: ModuleRef,
  ) {}

  async sync(params: ReinvestmentSyncParams): Promise<void> {
    const months = [...new Set(params.months)].sort();

    if (months.length === 0) {
      return;
    }

    const settings = await this.findSettingsUseCase.execute({
      owner: params.owner,
      ownerId: params.ownerId,
    });

    if (!settings?.enabled) {
      return;
    }

    const localeUserId =
      params.actorUserId ?? (params.owner === OwnerType.USER ? params.ownerId : undefined);
    const locale = localeUserId
      ? await this.getLocaleUseCase.execute({ userId: localeUserId })
      : 'pt-BR';
    const getTotalsUseCase = this.moduleRef.get(GetReinvestmentTotalsUseCase, { strict: false });
    const totals = await getTotalsUseCase.execute({
      months,
      owner: params.owner,
      ownerId: params.ownerId,
    });

    for (const total of totals) {
      await this.syncUseCase.execute({
        locale,
        missingFxCount: total.missingFxCount,
        month: total.month,
        owner: params.owner,
        ownerId: params.ownerId,
        totalCents: total.totalCents,
      });
    }
  }
}
