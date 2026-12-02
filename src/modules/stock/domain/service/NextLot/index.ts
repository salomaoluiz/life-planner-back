import { AllocationLot, consumeOrder } from '@stock/domain/service/LotAllocation';

export interface NextLot {
  brandId: string;
  expirationDate?: Date;
  lotId: string;
  openedAt?: Date;
}

// Spec 133 FR 10: the lot the consume action takes first (open lots first, then the earliest expiration, any brand).
export function nextLot(
  lots: ({ brandId: string } & AllocationLot)[],
  openedShelfLifeDays?: number,
): NextLot | null {
  const [first] = consumeOrder(
    lots.filter((lot) => lot.quantity > 0),
    openedShelfLifeDays,
  );

  if (!first) {
    return null;
  }

  const lot = lots.find((candidate) => candidate.id === first.id);

  return lot
    ? {
        brandId: lot.brandId,
        expirationDate: lot.expirationDate,
        lotId: lot.id,
        openedAt: lot.openedAt,
      }
    : null;
}
