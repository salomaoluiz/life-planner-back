import { BadRequestException, StreamableFile } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AttachmentTooLargeFilter } from '@api/travel/v1/attachment-too-large.filter';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { EnvService } from '@shared/infra/env/env.service';

import { contentDisposition, TripAttachmentController } from './trip-attachment.controller';
import { TripAttachmentService } from './trip-attachment.service';

const id = '3f2b1b8e-6a9e-4e56-8d36-0d9a0d7b2c11';
const request = { user: { id: 'user-1' } } as never;
const service = {
  delete: jest.fn(),
  file: jest.fn(),
  link: jest.fn(),
  list: jest.fn(),
  rename: jest.fn(),
  reorder: jest.fn(),
  upload: jest.fn(),
};

let setup: TripAttachmentController;

function file(overrides: Record<string, unknown> = {}) {
  return {
    attachment: { extension: 'pdf', name: 'Voucher Ação', sha256: 'abc' },
    contentType: 'application/pdf',
    size: 3,
    stream: { destroy: jest.fn() },
    ...overrides,
  };
}
function response() {
  return { set: jest.fn(), status: jest.fn() };
}

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue({ ok: true }));

  const module = await Test.createTestingModule({
    controllers: [TripAttachmentController],
    providers: [
      { provide: TripAttachmentService, useValue: service },
      { provide: AttachmentTooLargeFilter, useValue: {} },
      { provide: EnvService, useValue: {} },
    ],
  })
    .overrideFilter(AttachmentTooLargeFilter)
    .useValue({})
    .compile();

  setup = module.get(TripAttachmentController);
});

describe('TripAttachmentController', () => {
  it('SHOULD pass list, rename, reorder, link AND delete to the service with validated bodies', async () => {
    await setup.list(request, id);
    await setup.rename(request, id, { name: 'Novo' });
    await setup.reorder(request, id, { ids: ['a'] });
    await setup.link(request, id, { disposition: 'attachment' });
    await setup.delete(request, id);

    expect(service.rename).toHaveBeenCalledWith('user-1', id, 'Novo');
    expect(service.reorder).toHaveBeenCalledWith('user-1', id, ['a']);
    expect(service.link).toHaveBeenCalledWith('user-1', id, { disposition: 'attachment' });
    await expect(setup.rename(request, id, {})).rejects.toThrow(ValidationError);
    await expect(setup.link(request, id, { variant: 'thumb' })).rejects.toThrow(ValidationError);
  });

  it('SHOULD upload the file with its optional name AND refuse a request without file', async () => {
    const upload = { buffer: Buffer.from('x'), originalname: 'a.pdf' };

    await setup.upload(request, id, upload, { name: 'Nome' });
    await setup.upload(request, id, upload, {});

    expect(service.upload).toHaveBeenNthCalledWith(1, 'user-1', id, upload, 'Nome');
    expect(service.upload).toHaveBeenNthCalledWith(2, 'user-1', id, upload, undefined);
    await expect(setup.upload(request, id, undefined, {})).rejects.toThrow(BadRequestException);
  });

  it('SHOULD stream a JWT file with nosniff, the disposition AND no-cache', async () => {
    const res = response();

    service.file.mockResolvedValue(file());

    const result = await setup.file(request, res as never, id, {});

    expect(result).toBeInstanceOf(StreamableFile);
    expect(res.set).toHaveBeenCalledWith(
      expect.objectContaining({
        'Cache-Control': 'private, no-cache',
        ETag: '"abc"',
        'X-Content-Type-Options': 'nosniff',
      }),
    );
    expect(res.set).toHaveBeenCalledWith(
      'Content-Disposition',
      expect.stringContaining("filename*=UTF-8''Voucher%20A%C3%A7%C3%A3o.pdf"),
    );
    expect(res.set).not.toHaveBeenCalledWith('Content-Security-Policy', expect.anything());
  });

  it('SHOULD add the CSP to images AND the remaining lifetime to a signed URL', async () => {
    const res = response();
    const exp = Math.floor(Date.now() / 1000) + 120;

    service.file.mockResolvedValue(file({ contentType: 'image/webp', exp }));

    await setup.file({ user: undefined } as never, res as never, id, {
      exp: String(exp),
      sig: 's',
      uid: 'u',
      variant: 'thumb',
    });

    expect(res.set).toHaveBeenCalledWith(
      expect.objectContaining({
        'Cache-Control': expect.stringMatching(/^private, max-age=(119|120)$/),
        ETag: '"abc-thumb"',
      }),
    );
    expect(res.set).toHaveBeenCalledWith(
      'Content-Security-Policy',
      "default-src 'none'; img-src 'self'",
    );
    expect(service.file).toHaveBeenCalledWith(undefined, id, expect.objectContaining({ uid: 'u' }));
  });

  it('SHOULD answer 304 WHEN If-None-Match matches AND close the stream', async () => {
    const res = response();
    const found = file();

    service.file.mockResolvedValue(found);

    await expect(setup.file(request, res as never, id, {}, '"abc"')).resolves.toBeUndefined();
    expect(res.status).toHaveBeenCalledWith(304);
    expect(found.stream.destroy).toHaveBeenCalled();
  });
});

describe('contentDisposition', () => {
  it('SHOULD keep an ASCII fallback AND the RFC 5987 name', () => {
    expect(contentDisposition('attachment', 'Ingresso "Torre"; Belém', 'jpg')).toBe(
      'attachment; filename="Ingresso _Torre__ Bel_m.jpg"; filename*=UTF-8\'\'Ingresso%20%22Torre%22%3B%20Bel%C3%A9m.jpg',
    );
  });
});
