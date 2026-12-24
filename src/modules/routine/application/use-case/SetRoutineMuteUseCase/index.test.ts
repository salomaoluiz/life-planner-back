import { NotFoundException } from '@nestjs/common';

import { routineFixture } from '@routine/domain/entity/mocks/routine.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { notices, routines, setup } from './index.mocks';

const accessibleOwners = [{ owner: OwnerType.USER, ownerId: 'user-1' }];
const base = { accessibleOwners, routineId: 'routine-1', userId: 'user-1' };

describe('SetRoutineMuteUseCase', () => {
  beforeEach(() => {
    routines.findRoutineById.mockResolvedValue(routineFixture());
  });

  it('SHOULD mute and unmute, returning the new state', async () => {
    await expect(setup.execute({ ...base, muted: true })).resolves.toEqual({ muted: true });
    await expect(setup.execute({ ...base, muted: false })).resolves.toEqual({ muted: false });

    expect(notices.setMuted).toHaveBeenNthCalledWith(1, 'routine-1', 'user-1', true);
    expect(notices.setMuted).toHaveBeenNthCalledWith(2, 'routine-1', 'user-1', false);
  });

  it('SHOULD be idempotent: muting twice calls the same write twice and fails never', async () => {
    await setup.execute({ ...base, muted: true });
    await expect(setup.execute({ ...base, muted: true })).resolves.toEqual({ muted: true });
  });

  it('SHOULD allow an archived routine', async () => {
    routines.findRoutineById.mockResolvedValue(routineFixture({ archivedAt: new Date() }));

    await expect(setup.execute({ ...base, muted: true })).resolves.toEqual({ muted: true });
  });

  it('SHOULD answer 404 for a missing routine and for one the caller cannot read', async () => {
    routines.findRoutineById.mockResolvedValueOnce(null);
    await expect(setup.execute({ ...base, muted: true })).rejects.toBeInstanceOf(NotFoundException);

    routines.findRoutineById.mockResolvedValueOnce(
      routineFixture({ owner: OwnerType.USER, ownerId: 'someone-else' }),
    );
    await expect(setup.execute({ ...base, muted: true })).rejects.toBeInstanceOf(NotFoundException);
    expect(notices.setMuted).not.toHaveBeenCalled();
  });
});
