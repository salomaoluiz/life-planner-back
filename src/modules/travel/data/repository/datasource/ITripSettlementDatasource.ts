import { Prisma } from '@db/client';

export interface ITripSettlementDatasource {
  count(tripId: string): Promise<number>;
  countByTravelers(tripId: string, travelerIds: string[]): Promise<Map<string, number>>;
  create(tripId: string, data: SettlementData, userId: string): Promise<SettlementRow>;
  delete(id: string): Promise<boolean>;
  find(id: string): Promise<null | SettlementRow>;
  findAll(tripId: string): Promise<SettlementRow[]>;
  findByTransaction(transactionId: string): Promise<null | SettlementRow>;
  list(
    tripId: string,
    params: { cursor?: string; limit: number; travelerId?: string },
  ): Promise<SettlementRow[]>;
  update(id: string, data: SettlementData, userId: string): Promise<SettlementRow>;
}
export type SettlementData = Omit<
  Prisma.TripSettlementUncheckedCreateInput,
  'created_by' | 'id' | 'trip_id' | 'updated_by'
>;
export type SettlementRow = Prisma.TripSettlementGetPayload<object>;
