import { Test } from '@nestjs/testing';

import { tripNoticeRepositorySpies } from '@travel/domain/entity/mocks/tripNotice.fixture';

import { FindTripReminderUsersUseCase } from './index';

export const noticeSpies = tripNoticeRepositorySpies();

export let setup: FindTripReminderUsersUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      FindTripReminderUsersUseCase,
      { provide: 'ITripNoticeRepository', useValue: noticeSpies },
    ],
  }).compile();

  setup = module.get(FindTripReminderUsersUseCase);
});
