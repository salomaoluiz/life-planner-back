import {
  TripSettlementEntity,
  TripSettlementInput,
} from '@travel/domain/entity/TripSettlementEntity';

export type ITripSettlementRepository = {
  count(tripId: string): Promise<number>;
  // Settlements per traveler, for the 409 TRAVELER_HAS_SHARES payload (spec 160 FR 28).
  countByTravelers(tripId: string, travelerIds: string[]): Promise<Map<string, number>>;
  create(tripId: string, input: TripSettlementInput, userId: string): Promise<TripSettlementEntity>;
  delete(id: string): Promise<boolean>;
  find(id: string): Promise<null | TripSettlementEntity>;
  findAll(tripId: string): Promise<TripSettlementEntity[]>;
  findByTransaction(transactionId: string): Promise<null | TripSettlementEntity>;
  // Newest first, keyset `date|id`; `limit + 1` rows are read by the caller's limit.
  list(
    tripId: string,
    params: { cursor?: string; limit: number; travelerId?: string },
  ): Promise<TripSettlementEntity[]>;
  update(id: string, input: TripSettlementInput, userId: string): Promise<TripSettlementEntity>;
};
