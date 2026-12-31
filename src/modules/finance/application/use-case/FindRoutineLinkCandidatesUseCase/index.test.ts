import { BadRequestException } from '@nestjs/common';

import {
  familyRoutine,
  personalRoutine,
  routineAccessibleOwners,
  routineRepositorySpies,
} from '@finance/domain/entity/mocks/RoutineLink.fixture';
import { RoutineGroupType, RoutineLinkCandidate } from '@finance/domain/entity/RoutineLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { FindRoutineLinkCandidatesUseCase } from './index';

const repository = routineRepositorySpies();
const base = {
  accessibleOwners: routineAccessibleOwners,
  actorUserId: 'user-1',
  routine: familyRoutine,
  today: '2026-12-25',
};
let setup: FindRoutineLinkCandidatesUseCase;

function candidate(groupId: string, date = '2026-12-01'): RoutineLinkCandidate {
  return {
    currency: 'BRL',
    date,
    description: groupId,
    groupId,
    groupType: RoutineGroupType.SINGLE,
    kind: 'EXPENSE',
    owner: OwnerType.FAMILY,
    ownerId: 'fam-1',
    value: 100,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  repository.findCandidates.mockResolvedValue([]);
  repository.findSuggestions.mockResolvedValue([]);
  setup = new FindRoutineLinkCandidatesUseCase(repository as never);
});

describe('FindRoutineLinkCandidatesUseCase (spec 187 FR 7-9)', () => {
  it('SHOULD default the period to the last 90 days ending today', async () => {
    await setup.execute(base);

    expect(repository.findCandidates).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '2026-09-26',
        limit: 30,
        routineId: 'routine-1',
        to: '2026-12-25',
      }),
    );
    expect(repository.findSuggestions).toHaveBeenCalledWith(
      expect.objectContaining({ from: '2026-09-26', limit: 10, to: '2026-12-25' }),
    );
  });

  it('SHOULD refuse a period above 2 years AND accept exactly 2 years minus a day', async () => {
    await expect(
      setup.execute({ ...base, from: '2024-12-25', to: '2026-12-25' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      setup.execute({ ...base, from: '2024-12-26', to: '2026-12-25' }),
    ).resolves.toBeDefined();
  });

  it('SHOULD give a family routine the family and the own personal rows', async () => {
    await setup.execute(base);

    expect(repository.findCandidates).toHaveBeenCalledWith(
      expect.objectContaining({
        owners: [
          { owner: OwnerType.FAMILY, ownerId: 'fam-1' },
          { owner: OwnerType.USER, ownerId: 'user-1' },
        ],
        readableOwners: routineAccessibleOwners,
      }),
    );
  });

  it('SHOULD give a personal routine only the own personal rows AND nothing to someone else', async () => {
    await setup.execute({ ...base, routine: personalRoutine });
    expect(repository.findCandidates).toHaveBeenCalledWith(
      expect.objectContaining({ owners: [{ owner: OwnerType.USER, ownerId: 'user-1' }] }),
    );

    jest.clearAllMocks();
    await expect(
      setup.execute({ ...base, actorUserId: 'user-2', routine: personalRoutine }),
    ).resolves.toEqual({ items: [], nextCursor: null });
    expect(repository.findCandidates).not.toHaveBeenCalled();
  });

  it('SHOULD return suggestions on the first page only AND keep them out of the items', async () => {
    repository.findSuggestions.mockResolvedValue([candidate('s1')]);
    repository.findCandidates.mockResolvedValue([candidate('s1'), candidate('c1')]);

    await expect(setup.execute(base)).resolves.toEqual({
      items: [candidate('c1')],
      nextCursor: null,
      suggestions: [candidate('s1')],
    });

    jest.clearAllMocks();
    repository.findCandidates.mockResolvedValue([candidate('s1')]);
    const next = await setup.execute({ ...base, cursor: '2026-12-01|z' });

    expect(repository.findSuggestions).not.toHaveBeenCalled();
    expect(next).toEqual({ items: [candidate('s1')], nextCursor: null });
  });

  it('SHOULD cap suggestions at 10 AND build the next cursor from the 30th item', async () => {
    repository.findSuggestions.mockResolvedValue(
      Array.from({ length: 12 }, (_, index) => candidate(`s${index}`)),
    );
    repository.findCandidates.mockResolvedValue(
      Array.from({ length: 31 }, (_, index) =>
        candidate(`c${String(index).padStart(2, '0')}`, '2026-11-30'),
      ),
    );

    const result = await setup.execute(base);

    expect(result.suggestions).toHaveLength(10);
    expect(result.items).toHaveLength(30);
    expect(result.nextCursor).toBe('2026-11-30|c29');
  });

  it('SHOULD pass the search text AND the cursor through', async () => {
    await setup.execute({ ...base, cursor: '2026-12-01|g9', q: 'vet' });

    expect(repository.findCandidates).toHaveBeenCalledWith(
      expect.objectContaining({ cursor: '2026-12-01|g9', q: 'vet' }),
    );
  });

  it('SHOULD still list candidates for an archived routine', async () => {
    await expect(
      setup.execute({ ...base, routine: { ...familyRoutine, archived: true } }),
    ).resolves.toEqual({ items: [], nextCursor: null, suggestions: [] });
  });
});
