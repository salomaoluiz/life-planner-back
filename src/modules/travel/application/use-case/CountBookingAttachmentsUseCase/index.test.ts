import { attachmentRepositorySpies } from '@travel/domain/entity/mocks/attachment.fixture';

import { CountBookingAttachmentsUseCase } from './index';

const attachments = attachmentRepositorySpies();
const setup = new CountBookingAttachmentsUseCase(attachments as never);

describe('CountBookingAttachmentsUseCase', () => {
  it('SHOULD answer a record of the bookings that have files', async () => {
    attachments.countByBookings.mockResolvedValue(new Map([['b-1', 2]]));

    await expect(setup.execute({ bookingIds: ['b-1', 'b-2'] })).resolves.toEqual({ 'b-1': 2 });
    expect(attachments.countByBookings).toHaveBeenCalledWith(['b-1', 'b-2']);
  });
});
