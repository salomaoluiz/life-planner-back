import { ForbiddenException, Injectable } from '@nestjs/common';

import {
  ReinvestmentSettingsBodyType,
  ReinvestmentSettingsOutputType,
} from '@api/investment/v1/dto/reinvestment.dto';
import { GetUserFamilyAccessUseCase } from '@family/application/use-case/GetUserFamilyAccessUseCase';
import { GetReinvestmentSettingsUseCase } from '@finance/application/use-case/GetReinvestmentSettingsUseCase';
import { SetReinvestmentSettingsUseCase } from '@finance/application/use-case/SetReinvestmentSettingsUseCase';
import { SyncReinvestmentUseCase } from '@finance/application/use-case/SyncReinvestmentUseCase';
import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { todayInSaoPaulo } from '@investment/application/service/Today';
import { GetNotificationLocaleUseCase } from '@notification/application/use-case/GetNotificationLocaleUseCase';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { Database } from '@shared/infra/db/Database';

function toOutput(view: {
  accountId: null | string;
  categoryId: null | string;
  enabled: boolean;
  owner: OwnerType;
  ownerId: string;
  preview: {
    amountCents: number;
    missingFxCount: number;
    month: string;
    receivedCents: number;
  };
}): ReinvestmentSettingsOutputType {
  return {
    accountId: view.accountId,
    categoryId: view.categoryId,
    enabled: view.enabled,
    owner: view.owner,
    ownerId: view.ownerId,
    preview: view.preview,
  };
}

// Spec 165: the API only validates and aggregates; the rules live in the finance use cases. Turning reinvestment on
// recalculates the current month right after the upsert, in the same transaction.
@Injectable()
export class ReinvestmentSettingsService {
  constructor(
    private readonly getReinvestmentSettingsUseCase: GetReinvestmentSettingsUseCase,
    private readonly setReinvestmentSettingsUseCase: SetReinvestmentSettingsUseCase,
    private readonly syncReinvestmentUseCase: SyncReinvestmentUseCase,
    private readonly getNotificationLocaleUseCase: GetNotificationLocaleUseCase,
    private readonly getUserFamilyAccessUseCase: GetUserFamilyAccessUseCase,
    private readonly db: Database,
  ) {}

  async get(userId: string, ownerId?: string): Promise<ReinvestmentSettingsOutputType> {
    const target = await this.resolveOwner(userId, ownerId);
    const month = todayInSaoPaulo().slice(0, 7);
    const view = await this.getReinvestmentSettingsUseCase.execute({
      accessibleOwners: target.accessibleOwners,
      month,
      owner: target.owner,
      ownerId: target.ownerId,
    });

    return toOutput(view);
  }

  private async resolveOwner(
    userId: string,
    ownerId?: string,
  ): Promise<{ accessibleOwners: OwnerAccess[]; owner: OwnerType; ownerId: string }> {
    const families = await this.getUserFamilyAccessUseCase.execute(userId);
    const accessibleOwners: OwnerAccess[] = [
      { owner: OwnerType.USER, ownerId: userId },
      ...families.map(({ archived, familyId }) => ({
        archived,
        owner: OwnerType.FAMILY,
        ownerId: familyId,
      })),
    ];
    const target = ownerId ?? userId;
    const access = accessibleOwners.find((item) => item.ownerId === target);

    if (!access) {
      throw new ForbiddenException('You cannot read one of the requested owners');
    }

    return { accessibleOwners, owner: access.owner, ownerId: access.ownerId };
  }

  async set(
    userId: string,
    ownerId: string | undefined,
    input: ReinvestmentSettingsBodyType,
  ): Promise<ReinvestmentSettingsOutputType> {
    const target = await this.resolveOwner(userId, ownerId);
    const month = todayInSaoPaulo().slice(0, 7);

    return this.db.runInTransaction(async () => {
      const result = await this.setReinvestmentSettingsUseCase.execute({
        accessibleOwners: target.accessibleOwners,
        accountId: input.accountId,
        categoryId: input.categoryId,
        enabled: input.enabled,
        month,
        owner: target.owner,
        ownerId: target.ownerId,
        userId,
      });

      if (result.becameEnabled) {
        const locale = await this.getNotificationLocaleUseCase.execute({ userId });

        await this.syncReinvestmentUseCase.execute({
          locale,
          missingFxCount: result.preview.missingFxCount,
          month,
          owner: target.owner,
          ownerId: target.ownerId,
          totalCents: result.preview.receivedCents,
        });
      }

      return toOutput(result);
    });
  }
}
