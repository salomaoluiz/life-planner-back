import { StreamableFile } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { ValidationError } from '@shared/domain/error/ValidationError';

import { TripCalendarController } from './trip-calendar.controller';
import { TripCalendarService } from './trip-calendar.service';

const id = '3f2b1b8e-6a9e-4e56-8d36-0d9a0d7b2c11';
const request = { user: { id: 'user-1' } } as never;
const service = {
  bookingFile: jest.fn(),
  create: jest.fn(),
  download: jest.fn(),
  get: jest.fn(),
  remove: jest.fn(),
  rotate: jest.fn(),
  update: jest.fn(),
};
const file = { body: 'BEGIN:VCALENDAR', filename: 'viagem-ação.ics' };
let setup: TripCalendarController;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue({ ok: true }));
  service.download.mockResolvedValue(file);
  service.bookingFile.mockResolvedValue(file);

  const module = await Test.createTestingModule({
    controllers: [TripCalendarController],
    providers: [{ provide: TripCalendarService, useValue: service }],
  }).compile();

  setup = module.get(TripCalendarController);
});

describe('TripCalendarController', () => {
  it('SHOULD read, create, patch, rotate and delete the own link', async () => {
    await setup.get(request, id);
    await setup.create(request, id, { locale: 'en-US' });
    await setup.patch(request, id, { includeTrip: false });
    await setup.rotate(request, id);
    await setup.delete(request, id);

    expect(service.get).toHaveBeenCalledWith('user-1', id);
    expect(service.create).toHaveBeenCalledWith('user-1', id, { locale: 'en-US' });
    expect(service.update).toHaveBeenCalledWith('user-1', id, { includeTrip: false });
    expect(service.rotate).toHaveBeenCalledWith('user-1', id);
    expect(service.remove).toHaveBeenCalledWith('user-1', id);
  });

  it('SHOULD refuse an unknown field or a bad locale (400)', async () => {
    await expect(setup.create(request, id, { other: true })).rejects.toThrow(ValidationError);
    await expect(setup.patch(request, id, { locale: 'fr-FR' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD download the trip as an attachment with the query options', async () => {
    const response = { set: jest.fn() };

    const result = await setup.file(request, response as never, id, {
      itinerary: 'false',
      locale: 'en-US',
    });

    expect(result).toBeInstanceOf(StreamableFile);
    expect(service.download).toHaveBeenCalledWith('user-1', id, {
      includeItinerary: false,
      includeTrip: true,
      locale: 'en-US',
    });
    expect(response.set).toHaveBeenCalledWith(
      expect.objectContaining({
        'Cache-Control': 'private, no-store',
        'Content-Disposition': expect.stringContaining('attachment; filename="viagem-a__o.ics"'),
      }),
    );
  });

  it('SHOULD download one booking with the default locale', async () => {
    const response = { set: jest.fn() };

    await setup.bookingFile(request, response as never, id, {});

    expect(service.bookingFile).toHaveBeenCalledWith('user-1', id, 'pt-BR');
    await expect(
      setup.bookingFile(request, response as never, id, { locale: 'xx' }),
    ).rejects.toThrow(ValidationError);
  });
});
