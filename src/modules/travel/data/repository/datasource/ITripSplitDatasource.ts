import { Prisma } from '@db/client';
import { TripShareTargetKind } from '@travel/domain/enum';

export const SHARE_INCLUDE = {
  people: { orderBy: { traveler: { position: 'asc' } } },
} satisfies Prisma.TripExpenseShareInclude;

export interface GuestExpenseData {
  amount: number;
  amount_brl: number;
  category_id: null | string;
  currency: string;
  date: Date;
  description: string;
  fx_rate: null | string;
  fx_rate_source: null | string;
  notes: null | string;
  paid_by_traveler_id: string;
}
export type GuestExpenseRow = Prisma.TripGuestExpenseGetPayload<object>;
export interface ITripSplitDatasource {
  countGuestExpenses(tripId: string): Promise<number>;
  createGuestExpense(
    tripId: string,
    data: GuestExpenseData,
    share: ShareWriteData,
    userId: string,
  ): Promise<GuestExpenseRow>;
  deleteGuestExpense(id: string): Promise<boolean>;
  findGroups(tripId: string): Promise<SplitGroupRow[]>;
  findGuestExpense(id: string): Promise<GuestExpenseRow | null>;
  findSettings(tripId: string): Promise<null | SplitSettingsRow>;
  findShares(tripId: string): Promise<ShareRow[]>;
  findUsage(tripId: string, travelerIds: string[]): Promise<TravelerUsageRow[]>;
  listGuestExpenses(tripId: string): Promise<GuestExpenseRow[]>;
  pruneShares(tripId: string, validTargets: ShareTargetData[]): Promise<number>;
  redistribute(
    tripId: string,
    travelerIds: string[],
  ): Promise<{ deletedGuestExpenses: number; unsharedTargets: number }>;
  replaceGroups(
    tripId: string,
    groups: { id?: string; name: string; travelerIds: string[] }[],
  ): Promise<void>;
  saveSettings(
    tripId: string,
    enabled: boolean,
    defaultRule: 'EQUAL_ALL' | 'NONE',
    userId: string,
  ): Promise<void>;
  updateGuestExpense(
    id: string,
    data: GuestExpenseData,
    share: null | ShareWriteData,
    userId: string,
  ): Promise<GuestExpenseRow>;
  writeShares(
    tripId: string,
    changes: { deletes: ShareTargetData[]; upserts: ShareWriteData[] },
    userId: null | string,
  ): Promise<ShareRow[]>;
}
export type ShareRow = Prisma.TripExpenseShareGetPayload<{ include: typeof SHARE_INCLUDE }>;
export interface ShareTargetData {
  id: string;
  kind: TripShareTargetKind;
}
export interface ShareWriteData {
  mode: 'AMOUNTS' | 'EQUAL' | 'WEIGHTS' | null;
  people: { amount: null | number; travelerId: string; weight: null | number }[];
  state: 'OURS' | 'SHARED';
  target: ShareTargetData;
}
export type SplitGroupRow = Prisma.TripSplitGroupGetPayload<{
  include: { travelers: { select: { id: true } } };
}>;
export type SplitSettingsRow = Prisma.TripSplitSettingsGetPayload<object>;
export interface TravelerUsageRow {
  paidCount: number;
  shareCount: number;
  travelerId: string;
}
