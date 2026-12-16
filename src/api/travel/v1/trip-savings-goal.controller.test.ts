import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { TripSavingsGoalController } from '@api/travel/v1/trip-savings-goal.controller';
import { TripSavingsGoalService } from '@api/travel/v1/trip-savings-goal.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const id = faker.string.uuid();
const recurrenceId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const service = {
  candidates: jest.fn(),
  clearTransfer: jest.fn(),
  get: jest.fn(),
  remove: jest.fn(),
  save: jest.fn(),
  setTransfer: jest.fn(),
};
const body = {
  deadline: '2027-04-11',
  followBudget: false,
  sources: [{ accountId: faker.string.uuid(), kind: 'ACCOUNT' }],
  targetAmount: 1500000,
};
let setup: TripSavingsGoalController;

beforeEach(async () => {
  jest.clearAllMocks();
  service.get.mockResolvedValue({ goal: null, readOnly: false });

  const module = await Test.createTestingModule({
    controllers: [TripSavingsGoalController],
    providers: [{ provide: TripSavingsGoalService, useValue: service }],
  }).compile();

  setup = module.get(TripSavingsGoalController);
});

describe('TripSavingsGoalController (spec 161 section 7)', () => {
  it('SHOULD read the goal with the client today', async () => {
    await setup.get(request, id, { today: '2026-12-11' });

    expect(service.get).toHaveBeenCalledWith(userId, id, '2026-12-11');
    await expect(setup.get(request, id, { today: 'tomorrow' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD save the goal replacing the sources AND refuse an invalid body', async () => {
    await setup.save(request, id, body, { today: '2026-12-11' });

    expect(service.save).toHaveBeenCalledWith(
      userId,
      id,
      expect.objectContaining({ deadline: '2027-04-11', targetAmount: 1500000 }),
      '2026-12-11',
    );
    await expect(setup.save(request, id, { ...body, extra: 1 }, {})).rejects.toThrow(
      ValidationError,
    );
    await expect(setup.save(request, id, { ...body, targetAmount: 0 }, {})).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD delete the goal AND link or unlink the monthly transfer', async () => {
    await setup.delete(request, id);
    await setup.setTransfer(request, id, { recurrenceId }, { today: '2026-12-11' });
    await setup.clearTransfer(request, id);

    expect(service.remove).toHaveBeenCalledWith(userId, id);
    expect(service.setTransfer).toHaveBeenCalledWith(userId, id, recurrenceId, '2026-12-11');
    expect(service.clearTransfer).toHaveBeenCalledWith(userId, id);
    await expect(setup.setTransfer(request, id, { recurrenceId: 'x' }, {})).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD list the source candidates', async () => {
    await setup.candidates(request, id, { today: '2026-12-11' });

    expect(service.candidates).toHaveBeenCalledWith(userId, id, '2026-12-11');
  });
});
