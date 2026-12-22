import { OwnerAccess } from '@investment/domain/entity/OwnerAccess';
import { AllocationTarget } from '@investment/domain/service/AllocationView';

// Spec 139 FR 17: the simulator settings remembered per owner.
export interface AllocationSettings {
  // Spec 170: optional limit of one asset in the portfolio (basis points), null when none.
  maxAssetPortfolioBp: null | number;
  maxAssets: number;
  minBlockCents: number;
}
// `maxAssetPortfolioBp` undefined keeps the stored limit (older callers).
export type AllocationSettingsInput = {
  maxAssetPortfolioBp?: null | number;
} & Omit<AllocationSettings, 'maxAssetPortfolioBp'>;
export type IAllocationRepository = {
  // Account and family deletion; idempotent.
  deleteByOwner(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<void>;
  findSettings(
    access: Pick<OwnerAccess, 'owner' | 'ownerId'>,
  ): Promise<AllocationSettings | undefined>;
  findTargets(access: Pick<OwnerAccess, 'owner' | 'ownerId'>): Promise<AllocationTarget[]>;
  // FR 2: deletes and inserts the owner's rows in ONE transaction (an empty list clears them).
  replaceTargets(
    access: Pick<OwnerAccess, 'owner' | 'ownerId'>,
    targets: AllocationTarget[],
  ): Promise<void>;
  upsertSettings(
    access: Pick<OwnerAccess, 'owner' | 'ownerId'>,
    settings: AllocationSettingsInput,
  ): Promise<AllocationSettings>;
};
