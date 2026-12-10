import { attachmentFixture } from '@travel/domain/entity/mocks/attachment.fixture';
import { bookingRepositorySpies } from '@travel/domain/entity/mocks/booking.fixture';
import { tripRepositorySpies } from '@travel/domain/entity/mocks/trip.fixture';

import { PrepareBookingAttachmentUseCase } from './index';

const trips = tripRepositorySpies();
const bookings = bookingRepositorySpies();
const storage = { delete: jest.fn(), put: jest.fn() };
const images = { process: jest.fn(), thumbnail: jest.fn() };
const env = { fileImageMaxSide: 2400, fileThumbSide: 320 };
const setup = new PrepareBookingAttachmentUseCase(
  trips as never,
  bookings as never,
  storage as never,
  images as never,
  env as never,
);

export { attachmentFixture, bookings, images, setup, storage, trips };
