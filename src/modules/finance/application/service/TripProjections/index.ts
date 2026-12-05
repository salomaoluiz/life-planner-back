import { FindTripRowsInput } from '@finance/application/dto/TripLink';
import { GetProjectionsUseCase } from '@finance/application/use-case/GetProjectionsUseCase';
import { ProjectedOccurrence } from '@finance/domain/entity/ProjectedOccurrence';

// Spec 144 rule 17: the occurrences of the linked series that are not rows yet (the months after the current one) up to
// the end of the trip, at most 12 months. Only series the caller reads are projected.
export async function findTripProjections(
  getProjectionsUseCase: GetProjectionsUseCase,
  params: Pick<FindTripRowsInput, 'accessibleOwners' | 'today' | 'trip'>,
): Promise<ProjectedOccurrence[]> {
  const from = params.today.slice(0, 7);
  const last = params.trip.endDate.slice(0, 7);

  if (last < from) {
    return [];
  }

  const to = monthsAfter(from, 11) < last ? monthsAfter(from, 11) : last;
  const found = await getProjectionsUseCase.execute({
    accessibleOwners: params.accessibleOwners,
    filter: { tripId: params.trip.id },
    from,
    to,
    today: params.today,
  });

  return found.filter(
    (item) => item.date <= params.trip.endDate && item.transferSide === undefined,
  );
}

function monthsAfter(month: string, count: number): string {
  const [year, value] = month.split('-').map(Number);
  const index = year * 12 + (value - 1) + count;

  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}
