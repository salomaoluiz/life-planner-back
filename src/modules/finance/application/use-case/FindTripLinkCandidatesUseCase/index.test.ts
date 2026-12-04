import { BadRequestException } from '@nestjs/common';

import {
  accessibleOwners,
  tripInput,
  tripRepositorySpies,
} from '@finance/domain/entity/mocks/TripLink.fixture';
import { TripGroupType } from '@finance/domain/entity/TripLink';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { FindTripLinkCandidatesUseCase } from './index';

const repository = tripRepositorySpies();
const base = { accessibleOwners, actorUserId: 'user-1', source: 'ALL' as const, trip: tripInput };
let setup: FindTripLinkCandidatesUseCase;

function candidate(index: number) {
  return {
    currency: 'BRL',
    date: '2027-02-01',
    description: `Row ${index}`,
    groupId: `g${index}`,
    groupType: TripGroupType.SINGLE,
    owner: OwnerType.FAMILY,
    ownerId: 'fam-1',
    value: 100,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  setup = new FindTripLinkCandidatesUseCase(repository as never);
});

describe('FindTripLinkCandidatesUseCase (spec 144 rules 11 and 12)', () => {
  it('SHOULD default the period to 90 days before the start up to the end AND read both owners of a family trip', async () => {
    repository.findCandidates.mockResolvedValue([]);

    await setup.execute(base);

    expect(repository.findCandidates).toHaveBeenCalledWith({
      cursor: undefined,
      from: '2026-12-01',
      limit: 30,
      owners: [
        { owner: 'FAMILY', ownerId: 'fam-1' },
        { owner: 'USER', ownerId: 'user-1' },
      ],
      q: undefined,
      to: '2027-03-20',
    });
  });

  it.each([
    ['FAMILY', [{ owner: 'FAMILY', ownerId: 'fam-1' }]],
    ['PERSONAL', [{ owner: 'USER', ownerId: 'user-1' }]],
  ] as const)('SHOULD narrow a family trip to the %s source', async (source, owners) => {
    repository.findCandidates.mockResolvedValue([]);

    await setup.execute({ ...base, source });

    expect(repository.findCandidates).toHaveBeenCalledWith(expect.objectContaining({ owners }));
  });

  it('SHOULD read only the personal rows of a personal trip AND nothing for a trip of another user', async () => {
    repository.findCandidates.mockResolvedValue([]);

    await setup.execute({
      ...base,
      trip: { ...tripInput, owner: OwnerType.USER, ownerId: 'user-1' },
    });

    expect(repository.findCandidates).toHaveBeenCalledWith(
      expect.objectContaining({ owners: [{ owner: 'USER', ownerId: 'user-1' }] }),
    );

    repository.findCandidates.mockClear();

    await expect(
      setup.execute({ ...base, trip: { ...tripInput, owner: OwnerType.USER, ownerId: 'user-9' } }),
    ).resolves.toEqual({ items: [], nextCursor: null });
    expect(repository.findCandidates).not.toHaveBeenCalled();
  });

  it('SHOULD refuse a period over 2 years', async () => {
    await expect(
      setup.execute({ ...base, from: '2024-01-01', to: '2027-01-01' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('SHOULD cut the page at 30 AND hand the cursor of the last item', async () => {
    repository.findCandidates.mockResolvedValue(Array.from({ length: 31 }, (_, i) => candidate(i)));

    const page = await setup.execute(base);

    expect(page.items).toHaveLength(30);
    expect(page.nextCursor).toBe('2027-02-01|g29');
  });

  it('SHOULD have no cursor on the last page', async () => {
    repository.findCandidates.mockResolvedValue([candidate(1)]);

    expect((await setup.execute(base)).nextCursor).toBeNull();
  });
});
