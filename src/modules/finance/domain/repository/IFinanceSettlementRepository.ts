import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';
import {
  SettlementAccount,
  SettlementDirection,
  SettlementLinkFacts,
  SettlementRowCandidate,
  SettlementRowSummary,
} from '@finance/domain/entity/SettlementRow';

export interface CreateSettlementRowParams {
  accountId: string;
  date: string;
  description: string;
  direction: SettlementDirection;
  notes: null | string;
  tripId: string;
  value: number;
}
export interface FindSettlementCandidatesParams {
  currency: string;
  direction: SettlementDirection;
  from: string;
  limit: number;
  owners: OwnerAccess[];
  to: string;
  tripId: string;
}
export type IFinanceSettlementRepository = {
  // Ambient-transaction writes (spec 160): the caller runs them inside `Database.runInTransaction`.
  createRow(params: CreateSettlementRowParams): Promise<string>;
  deleteRow(id: string): Promise<void>;
  findAccount(id: string): Promise<null | SettlementAccount>;
  findCandidates(params: FindSettlementCandidatesParams): Promise<SettlementRowCandidate[]>;
  findLinkFacts(id: string): Promise<null | SettlementLinkFacts>;
  findRow(id: string): Promise<null | SettlementRowSummary>;
  findRows(ids: string[]): Promise<SettlementRowSummary[]>;
  linkRow(params: {
    direction: SettlementDirection;
    id: string;
    tripId: string;
  }): Promise<{ previousCategoryId: string }>;
  // Back to the previous category when it is still usable; otherwise only the lock goes (FR 27).
  releaseRow(params: { id: string; previousCategoryId: null | string }): Promise<void>;
  updateRow(
    id: string,
    params: { accountId: string; date: string; notes: null | string; value: number },
  ): Promise<void>;
};
