import { Test } from '@nestjs/testing';

import { GetTripShareTargetsUseCase } from './index';

// region Mocks

const tripRepositoryMock = { findRows: jest.fn() };

// endregion Mocks

let setup: GetTripShareTargetsUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  tripRepositoryMock.findRows.mockResolvedValue([]);

  const module = await Test.createTestingModule({
    providers: [
      GetTripShareTargetsUseCase,
      { provide: 'IFinanceTripRepository', useValue: tripRepositoryMock },
    ],
  }).compile();

  setup = module.get(GetTripShareTargetsUseCase);
});

const mocks = { tripRepository: tripRepositoryMock };
const spies = {};

export { mocks, setup, spies };
