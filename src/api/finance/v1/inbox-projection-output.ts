import { InboxProjectedItemApi } from '@api/finance/v1/dto/inbox.dto';
import { toInboxItemOutput } from '@api/finance/v1/inbox.service';
import { InboxProjectionItem } from '@finance/domain/service/InboxProjection';

// Spec 166: the 165 item plus `countsInBalance` (false when it has no account or card).
export function toProjectedInboxOutput(item: InboxProjectionItem): InboxProjectedItemApi {
  return { ...toInboxItemOutput(item.item), countsInBalance: item.countsInBalance };
}
