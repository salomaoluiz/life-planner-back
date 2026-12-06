import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { TripBudgetService } from '@api/travel/v1/trip-budget.service';
import { TripDayService } from '@api/travel/v1/trip-day.service';
import { TripExpenseService } from '@api/travel/v1/trip-expense.service';
import { TripReportService } from '@api/travel/v1/trip-report.service';
import { TripController } from '@api/travel/v1/trip.controller';
import { TripService } from '@api/travel/v1/trip.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const ownerId = faker.string.uuid();
const id = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  create: jest.fn(),
  delete: jest.fn(),
  get: jest.fn(),
  getGuestSuggestions: jest.fn(),
  getTravelMode: jest.fn(),
  list: jest.fn(),
  setTravelMode: jest.fn(),
  update: jest.fn(),
};

const expenseService = {
  candidates: jest.fn(),
  expenses: jest.fn(),
  link: jest.fn(),
  unlink: jest.fn(),
};

const budgetService = {
  get: jest.fn(),
  movePreview: jest.fn(),
  remove: jest.fn(),
  save: jest.fn(),
  suggestions: jest.fn(),
};

const dayService = { get: jest.fn() };
const reportService = { candidates: jest.fn(), compare: jest.fn(), report: jest.fn() };

let setup: TripController;

beforeEach(async () => {
  jest.clearAllMocks();
  [service, expenseService, budgetService, dayService, reportService]
    .flatMap((spies) => Object.values(spies))
    .forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [TripController],
    providers: [
      { provide: TripService, useValue: service },
      { provide: TripExpenseService, useValue: expenseService },
      { provide: TripBudgetService, useValue: budgetService },
      { provide: TripDayService, useValue: dayService },
      { provide: TripReportService, useValue: reportService },
    ],
  }).compile();

  setup = module.get(TripController);
});

describe('TripController', () => {
  it('SHOULD list with the validated query AND refuse a missing or unknown group', async () => {
    expect(
      await setup.list(request, { group: 'PAST', includeCancelled: 'true', today: '2027-01-01' }),
    ).toBe(result);
    expect(service.list).toHaveBeenCalledWith(userId, {
      group: 'PAST',
      includeCancelled: true,
      today: '2027-01-01',
    });

    await setup.list(request, { group: 'CURRENT', ownerId });

    expect(service.list).toHaveBeenLastCalledWith(userId, {
      group: 'CURRENT',
      includeCancelled: false,
      ownerId,
    });
    await expect(setup.list(request, {})).rejects.toThrow(ValidationError);
    await expect(setup.list(request, { group: 'ALL' })).rejects.toThrow(ValidationError);
    await expect(setup.list(request, { group: 'PAST', today: 'x' })).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD get a trip with the day of the caller', async () => {
    await setup.get(request, id, { today: '2027-01-01' });
    await setup.get(request, id, {});

    expect(service.get).toHaveBeenNthCalledWith(1, userId, id, '2027-01-01');
    expect(service.get).toHaveBeenNthCalledWith(2, userId, id, undefined);
  });

  it('SHOULD pass the bodies of the writes to the service', async () => {
    const body = { name: 'Portugal' };

    await setup.create(request, body, { today: '2027-01-01' });
    await setup.update(request, id, body, {});
    await setup.delete(request, id);

    expect(service.create).toHaveBeenCalledWith(userId, body, '2027-01-01');
    expect(service.update).toHaveBeenCalledWith(userId, id, body, undefined);
    expect(service.delete).toHaveBeenCalledWith(userId, id);
  });

  it('SHOULD read the guest suggestions with a validated owner AND an optional prefix', async () => {
    await setup.getGuestSuggestions(request, { ownerId, q: 'Mar' });
    await setup.getGuestSuggestions(request, { ownerId });

    expect(service.getGuestSuggestions).toHaveBeenNthCalledWith(1, userId, ownerId, 'Mar');
    expect(service.getGuestSuggestions).toHaveBeenNthCalledWith(2, userId, ownerId, undefined);
    await expect(setup.getGuestSuggestions(request, { ownerId: 'x' })).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD read the expenses AND the candidates with a validated query (spec 144)', async () => {
    expect(await setup.expenses(request, id, { cursor: 'c', today: '2027-03-05' })).toBe(result);
    expect(expenseService.expenses).toHaveBeenCalledWith(userId, id, {
      cursor: 'c',
      estimated: false,
      today: '2027-03-05',
    });

    await setup.expenses(request, id, { estimated: 'true' });

    expect(expenseService.expenses).toHaveBeenLastCalledWith(userId, id, { estimated: true });

    await setup.linkCandidates(request, id, { q: 'hotel' });

    expect(expenseService.candidates).toHaveBeenCalledWith(userId, id, {
      q: 'hotel',
      source: 'ALL',
    });
    await expect(setup.linkCandidates(request, id, { source: 'EVERYONE' })).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD link up to 100 groups AND unlink a row with its scope (spec 144)', async () => {
    const item = { groupId: faker.string.uuid(), groupType: 'INSTALLMENT_PLAN' };
    const rowId = faker.string.uuid();

    expect(await setup.link(request, id, { items: [item] })).toBe(result);
    expect(expenseService.link).toHaveBeenCalledWith(userId, id, [item]);
    await expect(setup.link(request, id, { items: [] })).rejects.toThrow(ValidationError);

    await setup.unlink(request, id, rowId, { scope: 'ONLY_THIS' });

    expect(expenseService.unlink).toHaveBeenCalledWith(userId, id, rowId, 'ONLY_THIS');

    await setup.unlink(request, id, rowId, {});

    expect(expenseService.unlink).toHaveBeenLastCalledWith(userId, id, rowId, undefined);
  });

  it('SHOULD read the travel mode AND validate the body of the switch (spec 145)', async () => {
    expect(await setup.getTravelMode(request)).toBe(result);
    expect(service.getTravelMode).toHaveBeenCalledWith(userId);

    await setup.setTravelMode(request, id, { enabled: false });

    expect(service.setTravelMode).toHaveBeenCalledWith(userId, id, false);
    await expect(setup.setTravelMode(request, id, {})).rejects.toThrow(ValidationError);
    await expect(setup.setTravelMode(request, id, { enabled: 'no' })).rejects.toThrow(
      ValidationError,
    );
    await expect(setup.setTravelMode(request, id, { enabled: true, x: 1 })).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD read, save, delete, suggest AND preview the move of a budget (spec 146)', async () => {
    const body = { lines: [{ amount: 1000, categoryId: faker.string.uuid() }], otherAmount: null };
    const familyId = faker.string.uuid();

    expect(await setup.getBudget(request, id, { today: '2027-04-14' })).toBe(result);
    expect(budgetService.get).toHaveBeenCalledWith(userId, id, '2027-04-14');
    expect(await setup.saveBudget(request, id, body, {})).toBe(result);
    expect(budgetService.save).toHaveBeenCalledWith(
      userId,
      id,
      {
        lines: [{ ...body.lines[0], inDaily: true }],
        otherAmount: null,
        otherInDaily: true,
      },
      undefined,
    );
    await setup.deleteBudget(request, id);
    expect(budgetService.remove).toHaveBeenCalledWith(userId, id);
    expect(await setup.budgetSuggestions(request, id)).toBe(result);
    expect(await setup.budgetMovePreview(request, id, { familyId })).toBe(result);
    expect(budgetService.movePreview).toHaveBeenCalledWith(userId, id, familyId);
  });

  it('SHOULD read the day panel with a required day AND the summary flag (spec 147)', async () => {
    expect(await setup.day(request, id, { today: '2027-04-14' })).toBe(result);
    expect(dayService.get).toHaveBeenCalledWith(userId, id, {
      summary: false,
      today: '2027-04-14',
    });

    await setup.day(request, id, { summary: 'true', today: '2027-04-14' });

    expect(dayService.get).toHaveBeenLastCalledWith(userId, id, {
      summary: true,
      today: '2027-04-14',
    });
    await expect(setup.day(request, id, {})).rejects.toThrow(ValidationError);
    await expect(setup.day(request, id, { today: 'yesterday' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD pass the date filter of the expenses (spec 147)', async () => {
    await setup.expenses(request, id, { date: '2027-04-14' });

    expect(expenseService.expenses).toHaveBeenLastCalledWith(userId, id, {
      date: '2027-04-14',
      estimated: false,
    });
  });

  it('SHOULD refuse a malformed budget body or move preview (spec 146)', async () => {
    await expect(setup.saveBudget(request, id, { lines: [] }, {})).rejects.toThrow(ValidationError);
    await expect(
      setup.saveBudget(
        request,
        id,
        { lines: [{ amount: 0, categoryId: id }], otherAmount: null },
        {},
      ),
    ).rejects.toThrow(ValidationError);
    await expect(setup.budgetMovePreview(request, id, {})).rejects.toThrow(ValidationError);
  });

  it('SHOULD serve the report, the comparison AND its candidates (spec 148)', async () => {
    expect(await setup.report(request, id, { today: '2027-05-01' })).toBe(result);
    expect(reportService.report).toHaveBeenCalledWith(userId, id, { today: '2027-05-01' });

    const ids = [faker.string.uuid(), faker.string.uuid()];

    expect(await setup.compare(request, { ids: ids.join(',') })).toBe(result);
    expect(reportService.compare).toHaveBeenCalledWith(userId, { ids });
    expect(await setup.compareCandidates(request, { cursor: 'c' })).toBe(result);
    await expect(setup.compare(request, { ids: ids[0] })).rejects.toThrow(ValidationError);
    await expect(setup.report(request, id, {})).rejects.toThrow(ValidationError);
  });
});
