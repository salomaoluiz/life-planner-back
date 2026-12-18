import { ForbiddenException, Inject, Optional, UnprocessableEntityException } from '@nestjs/common';

import {
  ReinvestmentSettingsView,
  SetReinvestmentSettingsInput,
  SetReinvestmentSettingsResult,
  SetReinvestmentSettingsSchema,
} from '@finance/application/dto/Reinvestment';
import { ensureOwnerWritable } from '@finance/application/service/OwnerWritable';
import { loadReinvestmentPreview } from '@finance/application/service/ReinvestmentSettingsPreview';
import AccountEntity from '@finance/domain/entity/AccountEntity';
import CategoryEntity from '@finance/domain/entity/CategoryEntity';
import { belongsToOwner } from '@finance/domain/entity/CategoryScope';
import { hasOwnerAccess, OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import { isSystemCategoryId } from '@finance/domain/entity/SystemCategory';
import { AccountStatus, TransactionType } from '@finance/domain/enum';
import {
  IFinanceAccountRepository,
  IFinanceCategoryRepository,
  IReinvestmentSettingsRepository,
  IReinvestmentTotalsSource,
  REINVESTMENT_TOTALS_SOURCE,
} from '@finance/domain/repository';
import { UseCaseWithParams } from '@shared/application/use-case/types';
import { validate } from '@shared/infra/validation';

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}
function invalid(code: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({ code, message, statusCode: 422 });
}

// Spec 165 FR 10: validates the owner (readable and writable: archived family -> 422), the default category (active
// EXPENSE category of that owner) and the default account (active account of that owner), then upserts the settings.
export class SetReinvestmentSettingsUseCase implements UseCaseWithParams<
  SetReinvestmentSettingsInput,
  SetReinvestmentSettingsResult
> {
  constructor(
    @Inject('IReinvestmentSettingsRepository')
    private readonly settingsRepository: IReinvestmentSettingsRepository,
    @Inject('IFinanceCategoryRepository')
    private readonly categoryRepository: IFinanceCategoryRepository,
    @Inject('IFinanceAccountRepository')
    private readonly accountRepository: IFinanceAccountRepository,
    @Optional()
    @Inject(REINVESTMENT_TOTALS_SOURCE)
    private readonly totalsSource?: IReinvestmentTotalsSource,
  ) {}

  private async assertAccount(accountId: string, target: OwnerAccess): Promise<void> {
    const account: AccountEntity | undefined =
      await this.accountRepository.findAccountById(accountId);

    if (
      !account ||
      account.status === AccountStatus.ARCHIVED ||
      account.owner !== target.owner ||
      account.ownerId !== target.ownerId
    ) {
      throw invalid('INVALID_ACCOUNT', 'Account must be an active account of the owner');
    }
  }

  private async assertCategory(categoryId: string, target: OwnerAccess): Promise<void> {
    const category: CategoryEntity | undefined =
      await this.categoryRepository.findCategoryById(categoryId);

    if (
      !category ||
      isSystemCategoryId(categoryId) ||
      category.status === AccountStatus.ARCHIVED ||
      category.type !== TransactionType.EXPENSE ||
      !belongsToOwner(category, target)
    ) {
      throw invalid('INVALID_CATEGORY', 'Category must be an active expense category of the owner');
    }
  }

  async execute(params: SetReinvestmentSettingsInput): Promise<SetReinvestmentSettingsResult> {
    const input = validate(SetReinvestmentSettingsSchema, params);
    const target = { owner: input.owner, ownerId: input.ownerId };

    if (!hasOwnerAccess(input.accessibleOwners, target)) {
      throw new ForbiddenException('Owner not accessible');
    }

    ensureOwnerWritable(input.accessibleOwners, target);

    const categoryId = input.categoryId ?? null;
    const accountId = input.accountId ?? null;

    if (categoryId !== null) {
      await this.assertCategory(categoryId, target);
    }
    if (accountId !== null) {
      await this.assertAccount(accountId, target);
    }

    const before = await this.settingsRepository.findSettings(target);
    const settings = await this.settingsRepository.upsertSettings({
      accountId,
      categoryId,
      enabled: input.enabled,
      owner: input.owner,
      ownerId: input.ownerId,
    });
    const month = input.month ?? currentMonth();
    const preview = await loadReinvestmentPreview(this.totalsSource, { ...target, month });
    const view: ReinvestmentSettingsView = {
      accountId: settings.accountId,
      categoryId: settings.categoryId,
      enabled: settings.enabled,
      owner: settings.owner,
      ownerId: settings.ownerId,
      preview,
    };

    return { ...view, becameEnabled: input.enabled && !(before?.enabled ?? false) };
  }
}
