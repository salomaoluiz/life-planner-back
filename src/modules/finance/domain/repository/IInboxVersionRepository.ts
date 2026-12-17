import { OwnerAccess } from '@finance/domain/entity/OwnerAccess';

// Spec 165: data versions of the inbox, separate from the finance versions (finance_inbox_versions table).
export type IInboxVersionRepository = {
  // The inbox version of each owner, in the same order as `owners` (0 when never written). One query.
  findVersions(owners: OwnerAccess[]): Promise<number[]>;
};
