import { Test } from '@nestjs/testing';

import { ReviewRepository } from './index';

export const spies = {
  deleteByOwner: jest.fn(),
  findAgenda: jest.fn(),
  findDue: jest.fn(),
  findLastReview: jest.fn(),
  findReviews: jest.fn(),
  findSettings: jest.fn(),
  findSettingsByOwners: jest.fn(),
  withLock: jest.fn(),
};
export const unitSpies = {
  agenda: jest.fn(),
  clearInactive: jest.fn(),
  insertReview: jest.fn(),
  saveSettings: jest.fn(),
  setDates: jest.fn(),
  setScore: jest.fn(),
  settings: jest.fn(),
};

export let setup: ReviewRepository;

beforeEach(async () => {
  jest.resetAllMocks();
  spies.withLock.mockImplementation(async (_owner, _id, work) => work(unitSpies));

  const module = await Test.createTestingModule({
    providers: [ReviewRepository, { provide: 'IReviewDatasource', useValue: spies }],
  }).compile();

  setup = module.get(ReviewRepository);
});
