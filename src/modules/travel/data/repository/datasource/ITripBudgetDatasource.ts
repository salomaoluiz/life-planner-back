import { Prisma } from '@db/client';
import { TripBudgetInput } from '@travel/domain/entity/TripBudgetEntity';

export const TRIP_BUDGET_INCLUDE = {
  lines: { orderBy: { position: 'asc' } },
} satisfies Prisma.TripBudgetInclude;

export interface ITripBudgetDatasource {
  delete(tripId: string): Promise<boolean>;
  findByTripId(tripId: string): Promise<null | TripBudgetRow>;
  findByTripIds(tripIds: string[]): Promise<TripBudgetRow[]>;
  save(tripId: string, budget: TripBudgetInput): Promise<{ created: boolean; row: TripBudgetRow }>;
}
export type TripBudgetRow = Prisma.TripBudgetGetPayload<{ include: typeof TRIP_BUDGET_INCLUDE }>;
