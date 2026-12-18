import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

export interface ReinvestmentSyncParams {
  // The acting user, when there is one (locale of the description).
  actorUserId?: string;
  // Affected months `YYYY-MM` (old and new month when a received income moves).
  months: string[];
  owner: OwnerType;
  ownerId: string;
  // Finance recalculation of the owner's monthly reinvestment item; inside the income write transaction.
}
// Spec 165 FR 15: investment knows this port only; the API layer binds it to finance's SyncReinvestmentUseCase (modules
// never import each other). Called inside the same transaction of every write that changes a received income.
export type IReinvestmentSync = {
  sync(params: ReinvestmentSyncParams): Promise<void>;
};

export const REINVESTMENT_SYNC = 'IReinvestmentSync';
