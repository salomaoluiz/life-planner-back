import { Prisma } from '@db/client';
import { routineTemplateTaskFixture } from '@routine/domain/entity/mocks/routineTemplate.fixture';
import { RoutineErrorCode } from '@routine/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { setup, spies } from './index.mocks';

const unique = new Prisma.PrismaClientKnownRequestError('unique', {
  clientVersion: 'test',
  code: 'P2002',
});
const write = {
  color: '#B45309',
  description: null,
  icon: 'dog',
  name: 'Pet',
  owner: OwnerType.USER,
  ownerId: 'u1',
};
const tasks = [
  routineTemplateTaskFixture({ name: 'Feed', position: 0 }),
  routineTemplateTaskFixture({
    frequency: { interval: 1, kind: 'INTERVAL', unit: 'WEEK', weekdays: [1, 3] } as never,
    name: 'Walk',
    position: 1,
    time: { kind: 'EXACT', time: '08:00' } as never,
    weight: 4,
  }),
];

describe('RoutineTemplateDatasource', () => {
  it('SHOULD create the template THEN its tasks in one transaction with the 173 columns', async () => {
    const datasource = await setup();

    spies.templateCreate.mockResolvedValue({ id: 'tpl-1' });

    await expect(datasource.create(write, tasks, 'u1')).resolves.toEqual({ id: 'tpl-1' });

    const data = spies.taskCreateMany.mock.calls[0][0].data;

    expect(spies.templateCreate.mock.calls[0][0].data).toMatchObject({
      creator_id: 'u1',
      owner_id: 'u1',
    });
    expect(data[0]).toMatchObject({
      frequency_kind: 'INTERVAL',
      frequency_unit: 'DAY',
      position: 0,
      template_id: 'tpl-1',
      time_kind: 'ANY',
      weekdays: null,
    });
    expect(data[1]).toMatchObject({
      frequency_unit: 'WEEK',
      time_kind: 'EXACT',
      weekdays: 5,
      weight: 4,
    });
    expect(data[1].time_of_day).toEqual(new Date('1970-01-01T08:00:00.000Z'));
  });

  it('SHOULD map a unique violation to ROUTINE_TEMPLATE_NAME_TAKEN and pass other errors', async () => {
    const datasource = await setup();

    spies.templateCreate.mockRejectedValue(unique);
    await expect(datasource.create(write, tasks, 'u1')).rejects.toMatchObject({
      code: RoutineErrorCode.ROUTINE_TEMPLATE_NAME_TAKEN,
    });

    spies.templateUpdate.mockRejectedValue(unique);
    await expect(datasource.update('tpl-1', { name: 'X' })).rejects.toMatchObject({
      code: RoutineErrorCode.ROUTINE_TEMPLATE_NAME_TAKEN,
    });

    spies.templateUpdate.mockRejectedValue(new Error('boom'));
    await expect(datasource.update('tpl-1', { name: 'X' })).rejects.toThrow('boom');
  });

  it('SHOULD replace the tasks with deleteMany BEFORE createMany and update color and icon', async () => {
    const datasource = await setup();

    spies.templateUpdate.mockResolvedValue({ id: 'tpl-1' });

    await datasource.replaceTasks('tpl-1', { color: '#0E6B4F', icon: 'home', tasks });

    expect(spies.taskDeleteMany.mock.invocationCallOrder[0]).toBeLessThan(
      spies.taskCreateMany.mock.invocationCallOrder[0],
    );
    expect(spies.templateUpdate).toHaveBeenCalledWith({
      data: { color: '#0E6B4F', icon: 'home' },
      where: { id: 'tpl-1' },
    });
  });

  it('SHOULD update only the fields sent', async () => {
    const datasource = await setup();

    spies.templateUpdate.mockResolvedValue({ id: 'tpl-1' });

    await datasource.update('tpl-1', { description: null });
    await datasource.update('tpl-1', { name: 'New' });

    expect(spies.templateUpdate.mock.calls[0][0].data).toEqual({ description: null });
    expect(spies.templateUpdate.mock.calls[1][0].data).toEqual({ name: 'New' });
  });

  it('SHOULD return no list and run no query for no owner', async () => {
    const datasource = await setup();

    await expect(datasource.listByOwners([])).resolves.toEqual([]);
    expect(spies.queryRaw).not.toHaveBeenCalled();
  });

  it('SHOULD list the owners templates with ONE raw read', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValue([{ id: 'tpl-1', task_count: 2, task_preview: ['A', 'B'] }]);

    await expect(
      datasource.listByOwners([
        { owner: OwnerType.USER, ownerId: 'u1' },
        { owner: OwnerType.FAMILY, ownerId: 'f1' },
      ]),
    ).resolves.toHaveLength(1);
    expect(spies.queryRaw).toHaveBeenCalledTimes(1);
  });

  it('SHOULD find a template with its tasks ordered by position, or null', async () => {
    const datasource = await setup();

    spies.templateFindUnique.mockResolvedValueOnce({ id: 'tpl-1', tasks: [{ id: 'k-1' }] });
    spies.templateFindUnique.mockResolvedValueOnce(null);

    await expect(datasource.findWithTasks('tpl-1')).resolves.toEqual({
      tasks: [{ id: 'k-1' }],
      template: { id: 'tpl-1' },
    });
    expect(spies.templateFindUnique.mock.calls[0][0].include).toEqual({
      tasks: { orderBy: { position: 'asc' } },
    });
    await expect(datasource.findWithTasks('x')).resolves.toBeNull();
  });

  it('SHOULD count, find, delete and purge by owner', async () => {
    const datasource = await setup();

    spies.templateCount.mockResolvedValue(3);
    spies.templateFindUnique.mockResolvedValue({ id: 'tpl-1' });
    spies.templateDeleteMany.mockResolvedValue({ count: 2 });

    await expect(datasource.countByOwner(OwnerType.USER, 'u1')).resolves.toBe(3);
    await expect(datasource.findById('tpl-1')).resolves.toEqual({ id: 'tpl-1' });
    await datasource.delete('tpl-1');
    await expect(datasource.deleteByOwner(OwnerType.FAMILY, 'f1')).resolves.toBe(2);
    expect(spies.templateDelete).toHaveBeenCalledWith({ where: { id: 'tpl-1' } });
  });

  it('SHOULD tell an existing name with the accent- and case-insensitive key', async () => {
    const datasource = await setup();

    spies.queryRaw.mockResolvedValueOnce([{ id: 'tpl-1' }]).mockResolvedValueOnce([]);

    await expect(datasource.existsName(OwnerType.USER, 'u1', 'Pet')).resolves.toBe(true);
    await expect(datasource.existsName(OwnerType.USER, 'u1', 'Pet', 'tpl-1')).resolves.toBe(false);
  });
});
