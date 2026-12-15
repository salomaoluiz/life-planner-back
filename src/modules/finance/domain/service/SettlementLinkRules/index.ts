import {
  SettlementDirection,
  SettlementLinkFacts,
  SettlementLinkRefusal,
} from '@finance/domain/entity/SettlementRow';

// Spec 160 FR 9: the first rule a row breaks to be linked as a settlement, or null when it may be linked.
export function checkSettlementLink(input: {
  currency: string;
  direction: SettlementDirection;
  facts: SettlementLinkFacts;
  tripId: string;
  writable: boolean;
}): null | SettlementLinkRefusal {
  const { facts } = input;

  if (!input.writable || facts.accountId === null) {
    return SettlementLinkRefusal.OWNER_NOT_ALLOWED;
  }
  if (facts.alreadySettlement) {
    return SettlementLinkRefusal.ALREADY_SETTLEMENT;
  }
  if (facts.systemRow) {
    return SettlementLinkRefusal.SYSTEM_ROW;
  }
  if (facts.externalLock) {
    return SettlementLinkRefusal.INVESTMENT_OR_LOCKED;
  }
  if (facts.projected || facts.cardRow) {
    return SettlementLinkRefusal.PROJECTED;
  }
  if (facts.installment) {
    return SettlementLinkRefusal.INSTALLMENT;
  }
  if (facts.series) {
    return SettlementLinkRefusal.SERIES;
  }
  if (facts.split) {
    return SettlementLinkRefusal.SPLIT;
  }
  if (facts.transfer) {
    return SettlementLinkRefusal.TRANSFER;
  }
  if (facts.stockPurchase) {
    return SettlementLinkRefusal.STOCK_PURCHASE;
  }
  if (facts.tripId !== null && facts.tripId !== input.tripId) {
    return SettlementLinkRefusal.OTHER_TRIP;
  }
  if ((facts.type === 'INCOME') !== (input.direction === SettlementDirection.IN)) {
    return SettlementLinkRefusal.DIRECTION;
  }
  if (facts.currency !== input.currency) {
    return SettlementLinkRefusal.CURRENCY;
  }

  return null;
}
