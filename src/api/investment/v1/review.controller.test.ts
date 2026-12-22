import { faker } from '@faker-js/faker';
import { Test } from '@nestjs/testing';

import { ReviewController } from '@api/investment/v1/review.controller';
import { ReviewService } from '@api/investment/v1/review.service';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { JwtPayload } from '@shared/infra/jwt/types';

const userId = faker.string.uuid();
const ownerId = faker.string.uuid();
const assetId = faker.string.uuid();
const request = { user: { id: userId } } as JwtPayload & Request;
const result = { ok: true };
const service = {
  get: jest.fn(),
  getAssetReviews: jest.fn(),
  getContext: jest.fn(),
  getSummary: jest.fn(),
  markReviewed: jest.fn(),
  postpone: jest.fn(),
  setSettings: jest.fn(),
  undoPostpone: jest.fn(),
};

let setup: ReviewController;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.values(service).forEach((spy) => spy.mockResolvedValue(result));

  const module = await Test.createTestingModule({
    controllers: [ReviewController],
    providers: [{ provide: ReviewService, useValue: service }],
  }).compile();

  setup = module.get(ReviewController);
});

describe('ReviewController review-context (spec 170)', () => {
  it('SHOULD read the context of the asset with the optional day AND refuse a bad day or id', async () => {
    expect(await setup.getContext(request, assetId, { today: '2026-12-22' })).toBe(result);
    expect(service.getContext).toHaveBeenCalledWith(userId, assetId, '2026-12-22');

    await setup.getContext(request, assetId, {});

    expect(service.getContext).toHaveBeenLastCalledWith(userId, assetId, undefined);
    await expect(setup.getContext(request, assetId, { today: 'tomorrow' })).rejects.toThrow(
      ValidationError,
    );
  });
});

describe('ReviewController', () => {
  it('SHOULD read the section and the summary with the validated query', async () => {
    expect(await setup.get(request, { ownerId, today: '2026-12-03' })).toBe(result);
    expect(service.get).toHaveBeenCalledWith(userId, ownerId, '2026-12-03');

    await setup.getSummary(request, {});

    expect(service.getSummary).toHaveBeenCalledWith(userId, undefined, undefined);
    await expect(setup.get(request, {})).rejects.toThrow(ValidationError);
    await expect(setup.get(request, { ownerId, today: 'tomorrow' })).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD save the settings AND refuse unknown fields', async () => {
    const body = { enabled: true, ownerId, windowMonths: 6 };

    await setup.setSettings(request, body);

    expect(service.setSettings).toHaveBeenCalledWith(userId, body);
    await expect(setup.setSettings(request, { ...body, extra: 1 })).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD mark an asset as reviewed, postpone it, undo AND read its history', async () => {
    await setup.markReviewed(request, assetId, { note: 'ok', score: 80 });
    await setup.postpone(request, assetId, {});
    await setup.undoPostpone(request, assetId, {});
    await setup.getAssetReviews(request, assetId, { cursor: 'abc' });

    expect(service.markReviewed).toHaveBeenCalledWith(userId, assetId, { note: 'ok', score: 80 });
    expect(service.postpone).toHaveBeenCalledWith(userId, assetId, undefined);
    expect(service.undoPostpone).toHaveBeenCalledWith(userId, assetId, undefined);
    expect(service.getAssetReviews).toHaveBeenCalledWith(userId, assetId, 'abc');
  });
});
