import { InboxProjectedItemApi, InboxProjectedUpcomingApi } from '@api/finance/v1/dto/inbox.dto';
import { toInboxItemOutput } from '@api/finance/v1/inbox.service';
import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import { InboxProjectionItem, isUpcomingProjection } from '@finance/domain/service/InboxProjection';

export type StoredProjectionItem = { item: FinanceInboxItemEntity } & InboxProjectionItem;

// Spec 172: the items that have a stored row (the ones an invoice can list).
export function isStoredProjection(item: InboxProjectionItem): item is StoredProjectionItem {
  return item.item !== undefined;
}
// Spec 166: the 165 item plus `countsInBalance` (false when it has no account or card).
export function toProjectedInboxOutput(item: StoredProjectionItem): InboxProjectedItemApi {
  return { ...toInboxItemOutput(item.item), countsInBalance: item.countsInBalance };
}
// Spec 172: a month row, stored or upcoming (`upcoming: true`, `key`, no `id`).
export function toMonthInboxOutput(
  item: InboxProjectionItem,
): InboxProjectedItemApi | InboxProjectedUpcomingApi {
  if (isUpcomingProjection(item)) {
    return { ...item.upcoming, countsInBalance: item.countsInBalance, upcoming: true };
  }

  return toProjectedInboxOutput(item as StoredProjectionItem);
}
