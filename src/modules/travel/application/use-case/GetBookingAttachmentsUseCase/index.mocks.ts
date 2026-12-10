import { attachmentRepositorySpies } from '@travel/domain/entity/mocks/attachment.fixture';
import { bookingRepositorySpies } from '@travel/domain/entity/mocks/booking.fixture';
import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { GetBookingAttachmentsUseCase } from './index';

const trips = tripRepositorySpies();
const bookings = bookingRepositorySpies();
const attachments = attachmentRepositorySpies();
const signer = { sign: jest.fn(() => 'sig'), verify: jest.fn() };
const env = { fileThumbUrlTtlSeconds: 3600 };
const setup = new GetBookingAttachmentsUseCase(
  trips as never,
  bookings as never,
  attachments as never,
  signer as never,
  env as never,
);

export { attachments, bookings, setup, signer, trips };
