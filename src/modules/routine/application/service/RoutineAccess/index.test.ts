import {
  routineFixture,
  routineRepositorySpies,
  taskFixture,
} from '@routine/domain/entity/mocks/routine.fixture';
import { RoutineErrorCode } from '@routine/domain/enum';
import { RoutineError } from '@routine/domain/error/RoutineError';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import {
  assertIcon,
  assertRoutineWritable,
  ensureOwnerWritable,
  isOwnerArchived,
  loadReadableRoutine,
  loadReadableTask,
  withRoutineErrors,
} from './index';

const owners = [
  { owner: OwnerType.USER, ownerId: 'user-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam-1' },
];

describe('RoutineAccess', () => {
  it('SHOULD answer 403 for an own reward request AND 409 for a taken name OR a closed request (spec 189)', async () => {
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(RoutineErrorCode.NOT_ALLOWED_OWN_REQUEST);
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(RoutineErrorCode.REWARD_NAME_TAKEN);
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(RoutineErrorCode.REDEMPTION_NOT_OPEN);
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(RoutineErrorCode.NOT_ENOUGH_POINTS, 'no', { available: 220 });
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ details: { available: 220 } }),
      status: 422,
    });
  });

  it('SHOULD turn a RoutineError into a 422 with its code AND pass other errors', async () => {
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(RoutineErrorCode.TASK_LIMIT, 'too many');
      }),
    ).rejects.toMatchObject({
      response: { code: 'TASK_LIMIT', statusCode: 422 },
      status: 422,
    });
    await expect(
      withRoutineErrors(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await expect(withRoutineErrors(async () => 1)).resolves.toBe(1);
  });

  it('SHOULD answer 409 for a room name that exists AND 422 for the other room codes', async () => {
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(RoutineErrorCode.ROOM_NAME_TAKEN, 'taken');
      }),
    ).rejects.toMatchObject({
      response: { code: 'ROOM_NAME_TAKEN', statusCode: 409 },
      status: 409,
    });

    for (const code of [
      RoutineErrorCode.ROOM_LIMIT,
      RoutineErrorCode.ROOM_NOT_IN_OWNER,
      RoutineErrorCode.ROOM_ORDER_INVALID,
      RoutineErrorCode.SCHEDULE_MODE_NOT_ALLOWED,
      RoutineErrorCode.LAST_DONE_INVALID,
      RoutineErrorCode.ROTATION_UNIT_NOT_ALLOWED,
      RoutineErrorCode.DONE_ON_INVALID,
      RoutineErrorCode.MARK_NOT_LATEST,
      RoutineErrorCode.NOTE_NOT_ALLOWED,
      RoutineErrorCode.NOTE_TOO_LONG,
    ]) {
      await expect(
        withRoutineErrors(async () => {
          throw new RoutineError(code, 'refused');
        }),
      ).rejects.toMatchObject({ status: 422 });
    }
  });

  it('SHOULD tell an archived family AND refuse a write on it', () => {
    const family = { owner: OwnerType.FAMILY, ownerId: 'fam-1' };

    expect(isOwnerArchived(owners, family)).toBe(true);
    expect(isOwnerArchived(owners, { owner: OwnerType.USER, ownerId: 'user-1' })).toBe(false);
    expect(() => ensureOwnerWritable(owners, family)).toThrow(
      expect.objectContaining({ status: 422 }),
    );
    expect(() =>
      ensureOwnerWritable(owners, { owner: OwnerType.USER, ownerId: 'user-1' }),
    ).not.toThrow();
  });

  it('SHOULD load a readable routine AND answer 404 for a missing or unreadable one', async () => {
    const spies = routineRepositorySpies();

    spies.findRoutineById
      .mockResolvedValueOnce(routineFixture())
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(routineFixture({ ownerId: 'someone-else' }));

    await expect(loadReadableRoutine(spies as never, owners, 'routine-1')).resolves.toMatchObject({
      id: 'routine-1',
    });
    await expect(loadReadableRoutine(spies as never, owners, 'x')).rejects.toMatchObject({
      status: 404,
    });
    await expect(loadReadableRoutine(spies as never, owners, 'y')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('SHOULD load a task through its routine AND answer 404 for a missing task', async () => {
    const spies = routineRepositorySpies();

    spies.findTaskById.mockResolvedValueOnce(taskFixture()).mockResolvedValueOnce(null);
    spies.findRoutineById.mockResolvedValue(routineFixture());

    await expect(loadReadableTask(spies as never, owners, 'task-1')).resolves.toMatchObject({
      task: { id: 'task-1' },
    });
    await expect(loadReadableTask(spies as never, owners, 'nope')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('SHOULD refuse a write on an archived routine with ROUTINE_ARCHIVED', () => {
    expect(() => assertRoutineWritable(routineFixture(), owners)).not.toThrow();
    expect(() => assertRoutineWritable(routineFixture({ archivedAt: new Date() }), owners)).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ code: 'ROUTINE_ARCHIVED' }) }),
    );
  });

  it('SHOULD check only a client-sent icon against the catalog', () => {
    expect(() => assertIcon(undefined, undefined)).not.toThrow();
    expect(() => assertIcon('home', ['home'])).not.toThrow();
    expect(() => assertIcon('nope', ['home'])).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ code: 'ICON_NOT_FOUND' }) }),
    );
    expect(() => assertIcon('home', undefined)).toThrow(expect.objectContaining({ status: 422 }));
  });

  it('SHOULD answer TASK_ASSIGNEES_CHANGED as a 409 AND keep the 422 for the other codes', async () => {
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(RoutineErrorCode.TASK_ASSIGNEES_CHANGED, 'changed');
      }),
    ).rejects.toMatchObject({
      response: { code: 'TASK_ASSIGNEES_CHANGED', statusCode: 409 },
      status: 409,
    });
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(RoutineErrorCode.WEIGHT_INVALID, 'bad');
      }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('SHOULD answer the swap request conflicts as a 409 with details AND the swap refusals as a 422 with details', async () => {
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(RoutineErrorCode.SWAP_REQUEST_NOT_OPEN, 'closed', {
          status: 'EXPIRED',
        });
      }),
    ).rejects.toMatchObject({
      response: { code: 'SWAP_REQUEST_NOT_OPEN', details: { status: 'EXPIRED' }, statusCode: 409 },
      status: 409,
    });
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(RoutineErrorCode.SWAP_REQUEST_STALE, 'stale');
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(RoutineErrorCode.SWAP_NOT_ALLOWED, 'no', { reason: 'MARKED' });
      }),
    ).rejects.toMatchObject({
      response: { code: 'SWAP_NOT_ALLOWED', details: { reason: 'MARKED' }, statusCode: 422 },
      status: 422,
    });
  });

  it('SHOULD answer a taken template name as a 409 and the other template codes as a 422', async () => {
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(RoutineErrorCode.ROUTINE_TEMPLATE_NAME_TAKEN, 'taken');
      }),
    ).rejects.toMatchObject({ response: { code: 'ROUTINE_TEMPLATE_NAME_TAKEN' }, status: 409 });

    for (const code of [
      RoutineErrorCode.ROUTINE_TEMPLATE_EMPTY,
      RoutineErrorCode.ROUTINE_TEMPLATE_LIMIT,
      RoutineErrorCode.ROUTINE_TEMPLATE_NOTHING_TO_ADD,
    ]) {
      await expect(
        withRoutineErrors(async () => {
          throw new RoutineError(code, 'no', { limit: '50' });
        }),
      ).rejects.toMatchObject({
        response: { code, details: { limit: '50' }, statusCode: 422 },
        status: 422,
      });
    }
  });
});

describe('spec 186 stock codes', () => {
  it.each([
    RoutineErrorCode.STOCK_LINK_LIMIT,
    RoutineErrorCode.STOCK_LINK_DUPLICATE,
    RoutineErrorCode.STOCK_QUANTITY_INVALID,
    RoutineErrorCode.STOCK_ITEM_NOT_IN_OWNER,
    RoutineErrorCode.STOCK_ITEM_NOT_FOUND,
    RoutineErrorCode.CONSUMPTION_ITEM_NOT_LINKED,
  ])('SHOULD answer %s as a 422', async (code) => {
    await expect(
      withRoutineErrors(async () => {
        throw new RoutineError(code, 'refused');
      }),
    ).rejects.toMatchObject({ response: { code, statusCode: 422 }, status: 422 });
  });
});
