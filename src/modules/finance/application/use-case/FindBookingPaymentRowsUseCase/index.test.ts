import {
  accessibleOwners,
  tripInput,
  tripRepositorySpies,
  tripRow,
} from '@finance/domain/entity/mocks/TripLink.fixture';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { FindBookingPaymentRowsUseCase } from './index';

const spies = tripRepositorySpies();
const setup = new FindBookingPaymentRowsUseCase(spies as never);

beforeEach(() => {
  jest.resetAllMocks();
});

describe('FindBookingPaymentRowsUseCase', () => {
  it('SHOULD keep only the rows of a booking, classified AND signed', async () => {
    spies.findRows.mockResolvedValue([
      tripRow({ bookingId: 'book-1', id: 'r1', paid: true, value: 228000 }),
      tripRow({ bookingId: 'book-1', id: 'r2', paid: false, type: 'INCOME' as never, value: 500 }),
      tripRow({ bookingId: null, id: 'r3' }),
      tripRow({
        bookingId: 'book-2',
        id: 'r4',
        installmentCount: 3,
        installmentPlanId: 'p1',
        owner: OwnerType.USER,
        ownerId: 'user-2',
      }),
    ]);

    const lines = await setup.execute({ accessibleOwners, actorUserId: 'user-1', trip: tripInput });

    expect(lines.map((line) => line.rowId)).toEqual(['r1', 'r2', 'r4']);
    expect(lines[0]).toMatchObject({
      bookingId: 'book-1',
      readOnly: false,
      state: 'PAID',
      value: 228000,
    });
    expect(lines[1]).toMatchObject({ state: 'SCHEDULED', value: -500 });
    expect(lines[2]).toMatchObject({
      groupId: 'p1',
      groupType: 'INSTALLMENT_PLAN',
      installmentCount: 3,
      readOnly: true,
    });
  });
});
