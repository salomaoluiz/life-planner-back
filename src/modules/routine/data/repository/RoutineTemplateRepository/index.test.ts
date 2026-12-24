import { Test } from '@nestjs/testing';

import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { RoutineTemplateRepository } from './index';

const datasource = {
  countByOwner: jest.fn(),
  create: jest.fn(),
  delete: jest.fn(),
  deleteByOwner: jest.fn(),
  existsName: jest.fn(),
  findById: jest.fn(),
  findWithTasks: jest.fn(),
  listByOwners: jest.fn(),
  replaceTasks: jest.fn(),
  update: jest.fn(),
};
const at = new Date('2026-12-24T10:00:00.000Z');
const row = {
  color: '#B45309',
  created_at: at,
  creator_id: 'u1',
  description: null,
  icon: 'dog',
  id: 'tpl-1',
  name: 'Pet',
  owner: 'USER',
  owner_id: 'u1',
  updated_at: at,
};
const taskRow = {
  day_period: null,
  frequency_interval: 1,
  frequency_kind: 'INTERVAL',
  frequency_unit: 'DAY',
  id: 'k-1',
  name: 'Feed',
  notes: null,
  position: 0,
  template_id: 'tpl-1',
  time_kind: 'ANY',
  time_of_day: null,
  times_per_week: null,
  weekdays: null,
  weight: 2,
};

async function setup(): Promise<RoutineTemplateRepository> {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      RoutineTemplateRepository,
      { provide: 'IRoutineTemplateDatasource', useValue: datasource },
    ],
  }).compile();

  return module.get(RoutineTemplateRepository);
}

describe('RoutineTemplateRepository', () => {
  it('SHOULD map the template writes', async () => {
    const repository = await setup();

    datasource.create.mockResolvedValue(row);
    datasource.replaceTasks.mockResolvedValue(row);
    datasource.update.mockResolvedValue(row);

    await expect(
      repository.create(
        {
          color: '#B45309',
          description: null,
          icon: 'dog',
          name: 'Pet',
          owner: OwnerType.USER,
          ownerId: 'u1',
        },
        [],
        'u1',
      ),
    ).resolves.toMatchObject({ id: 'tpl-1', ownerId: 'u1' });
    await expect(
      repository.replaceTasks('tpl-1', { color: '#B45309', icon: 'dog', tasks: [] }),
    ).resolves.toMatchObject({ id: 'tpl-1' });
    await expect(repository.update('tpl-1', { name: 'X' })).resolves.toMatchObject({ id: 'tpl-1' });
  });

  it('SHOULD map the reads and null for a missing template', async () => {
    const repository = await setup();

    datasource.findById.mockResolvedValueOnce(row).mockResolvedValueOnce(null);
    datasource.findWithTasks
      .mockResolvedValueOnce({ tasks: [taskRow], template: row })
      .mockResolvedValueOnce(null);
    datasource.listByOwners.mockResolvedValue([{ ...row, task_count: 4, task_preview: ['A'] }]);

    await expect(repository.findById('tpl-1')).resolves.toMatchObject({ id: 'tpl-1' });
    await expect(repository.findById('x')).resolves.toBeNull();
    await expect(repository.findWithTasks('tpl-1')).resolves.toMatchObject({
      tasks: [{ name: 'Feed', weight: 2 }],
      template: { id: 'tpl-1' },
    });
    await expect(repository.findWithTasks('x')).resolves.toBeNull();
    await expect(repository.listByOwners([])).resolves.toEqual([
      {
        data: { taskCount: 4, taskPreview: ['A'] },
        template: expect.objectContaining({ id: 'tpl-1' }),
      },
    ]);
  });

  it('SHOULD delegate the counts, the name check and the deletes', async () => {
    const repository = await setup();

    datasource.countByOwner.mockResolvedValue(2);
    datasource.existsName.mockResolvedValue(true);
    datasource.deleteByOwner.mockResolvedValue(3);

    await expect(repository.countByOwner(OwnerType.USER, 'u1')).resolves.toBe(2);
    await expect(repository.existsName(OwnerType.USER, 'u1', 'Pet', 'x')).resolves.toBe(true);
    await expect(repository.deleteByOwner(OwnerType.USER, 'u1')).resolves.toBe(3);
    await repository.delete('tpl-1');
    expect(datasource.delete).toHaveBeenCalledWith('tpl-1');
  });
});
