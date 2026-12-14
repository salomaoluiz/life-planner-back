import { Test } from '@nestjs/testing';

import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';
import { tripNoticeRepositorySpies } from '@travel/domain/entity/mocks/tripNotice.fixture';

import { SetTripNoticesMutedUseCase } from './index';

export const spies = tripRepositorySpies();
export const noticeSpies = tripNoticeRepositorySpies();

export let setup: SetTripNoticesMutedUseCase;

beforeEach(async () => {
  jest.resetAllMocks();

  const module = await Test.createTestingModule({
    providers: [
      SetTripNoticesMutedUseCase,
      { provide: 'ITripRepository', useValue: spies },
      { provide: 'ITripNoticeRepository', useValue: noticeSpies },
    ],
  }).compile();

  setup = module.get(SetTripNoticesMutedUseCase);
});
