import { Test } from '@nestjs/testing';

import { RoutineNoticeRepository } from './index';

const datasource = {
  create: jest.fn(),
  delete: jest.fn(),
  exists: jest.fn(),
  findByRoutines: jest.fn(),
  findByUser: jest.fn(),
};
let repository: RoutineNoticeRepository;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      RoutineNoticeRepository,
      { provide: 'IRoutineNoticeDatasource', useValue: datasource },
    ],
  }).compile();

  repository = module.get(RoutineNoticeRepository);
});

describe('RoutineNoticeRepository', () => {
  it('SHOULD key the mutes by routine and user', async () => {
    datasource.findByRoutines.mockResolvedValue([{ routine_id: 'r1', user_id: 'u1' }]);

    await expect(repository.findMutes(['r1'])).resolves.toEqual(new Set(['r1|u1']));
  });

  it('SHOULD list the routine ids a user muted', async () => {
    datasource.findByUser.mockResolvedValue([{ routine_id: 'r1' }, { routine_id: 'r2' }]);

    await expect(repository.findMutesOfUser('u1')).resolves.toEqual(new Set(['r1', 'r2']));
  });

  it('SHOULD answer isMuted from the datasource', async () => {
    datasource.exists.mockResolvedValue(true);

    await expect(repository.isMuted('r1', 'u1')).resolves.toBe(true);
  });

  it('SHOULD create on mute and delete on unmute', async () => {
    await repository.setMuted('r1', 'u1', true);
    await repository.setMuted('r1', 'u1', false);

    expect(datasource.create).toHaveBeenCalledWith('r1', 'u1');
    expect(datasource.delete).toHaveBeenCalledWith('r1', 'u1');
  });
});
