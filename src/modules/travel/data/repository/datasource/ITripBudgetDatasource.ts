import { Prisma } from '@db/client';

export const TRIP_BUDGET_INCLUDE = {
  lines: { orderBy: { position: 'asc' } },
} satisfies Prisma.TripBudgetInclude;

export interface ITripBudgetDatasource {
  delete(tripId: string): Promise<boolean>;
  findByTripId(tripId: string): Promise<null | TripBudgetRow>;
  save(
    tripId: string,
    budget: { lines: { amount: number; categoryId: string }[]; otherAmount: null | number },
  ): Promise<{ created: boolean; row: TripBudgetRow }>;
}
export type TripBudgetRow = Prisma.TripBudgetGetPayload<{ include: typeof TRIP_BUDGET_INCLUDE }>;
