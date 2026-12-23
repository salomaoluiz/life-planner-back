import {
  ConflictException,
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { analysisGroupSpies } from '@investment/application/service/AnalysisGroupSync/index.mocks';
import { quoteSpies } from '@investment/application/service/QuoteContext/index.mocks';
import { reviewAgendaSpies } from '@investment/application/service/ReviewAgendaSync/index.mocks';
import { valuationFixture } from '@investment/domain/entity/mocks/investment.fixture';
import { InvestmentAssetClass, InvestmentSectorSource } from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ValidationError } from '@shared/domain/error/ValidationError';

import { mocks, setup, spies } from './index.mocks';

const input = {
  accessibleOwners: mocks.owners,
  assetClass: InvestmentAssetClass.BR_STOCK,
  name: 'Itausa PN',
  owner: OwnerType.USER,
  ownerId: 'user-1',
  ticker: 'itsa4',
};

beforeEach(() => {
  quoteSpies.validate.mockResolvedValue({ sector: null });
  spies.findAssetByTicker.mockResolvedValue(undefined);
  spies.createAsset.mockResolvedValue(mocks.asset);
  spies.findAssetById.mockResolvedValue({ ...mocks.asset, operations: [], valuations: [] });
});

it('SHOULD enter the new asset in the review agenda of its owner (spec 141)', async () => {
  await setup.execute(input);

  expect(reviewAgendaSpies.reconcile).toHaveBeenCalledWith(
    { owner: OwnerType.USER, ownerId: 'user-1' },
    expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
  );
});

it('SHOULD link the new asset to the default groups of its class (spec 142)', async () => {
  await setup.execute(input);

  expect(analysisGroupSpies.onCreated).toHaveBeenCalledWith({
    assetClass: mocks.asset.assetClass,
    id: mocks.asset.id,
    owner: OwnerType.USER,
    ownerId: mocks.asset.ownerId,
  });
});

it('SHOULD store the ticker upper-cased with BRL as default currency', async () => {
  const view = await setup.execute(input);

  expect(spies.findAssetByTicker).toHaveBeenCalledWith(OwnerType.USER, 'user-1', 'ITSA4');
  expect(spies.createAsset).toHaveBeenCalledWith(
    expect.objectContaining({ currency: 'BRL', initialValuation: undefined, ticker: 'ITSA4' }),
  );
  expect(view.position.quantity.toString()).toBe('0');
  expect(view.operationCount).toBe(0);
});

it('SHOULD create the first valuation dated today WHEN a current unit price comes', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-09T12:00:00Z'));
  spies.findAssetById.mockResolvedValue({
    ...mocks.asset,
    operations: [],
    valuations: [valuationFixture({ date: '2026-11-09' })],
  });

  const view = await setup.execute({ ...input, currentUnitPrice: '10.53' });

  jest.useRealTimers();
  expect(spies.createAsset.mock.calls[0][0].initialValuation.date).toBe('2026-11-09');
  expect(spies.createAsset.mock.calls[0][0].initialValuation.unitPrice.toString()).toBe('10.53');
  expect(view.position.currentUnitPrice?.toString()).toBe('10.53');
});

it('SHOULD answer 409 WHEN the owner already has the ticker', async () => {
  spies.findAssetByTicker.mockResolvedValue(mocks.asset);

  await expect(setup.execute(input)).rejects.toThrow(
    new ConflictException('You already have this ticker'),
  );
  expect(spies.createAsset).not.toHaveBeenCalled();
});

it('SHOULD require a ticker for stock, FII and foreign stock but not for private', async () => {
  await expect(setup.execute({ ...input, ticker: undefined })).rejects.toBeInstanceOf(
    ValidationError,
  );
  await expect(
    setup.execute({ ...input, assetClass: InvestmentAssetClass.FOREIGN_STOCK, ticker: null }),
  ).rejects.toBeInstanceOf(ValidationError);
  await expect(
    setup.execute({ ...input, assetClass: InvestmentAssetClass.PRIVATE, ticker: undefined }),
  ).resolves.toBeDefined();
  expect(spies.findAssetByTicker).toHaveBeenCalledTimes(0);
});

it('SHOULD reject an invalid ticker, name AND price', async () => {
  await expect(setup.execute({ ...input, ticker: 'bad ticker!' })).rejects.toBeInstanceOf(
    ValidationError,
  );
  await expect(setup.execute({ ...input, name: '  ' })).rejects.toBeInstanceOf(ValidationError);
  await expect(setup.execute({ ...input, currentUnitPrice: '0' })).rejects.toBeInstanceOf(
    ValidationError,
  );
});

it('SHOULD answer 403 WHEN the owner is not accessible', async () => {
  await expect(setup.execute({ ...input, ownerId: 'other' })).rejects.toBeInstanceOf(
    ForbiddenException,
  );
});

it('SHOULD answer 422 WHEN the owner is an archived family', async () => {
  await expect(
    setup.execute({
      ...input,
      accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam' }],
      owner: OwnerType.FAMILY,
      ownerId: 'fam',
    }),
  ).rejects.toBeInstanceOf(UnprocessableEntityException);
});

it('SHOULD fall back to an empty detail WHEN the asset cannot be re-read', async () => {
  spies.findAssetById.mockResolvedValue(undefined);

  await expect(setup.execute(input)).resolves.toMatchObject({ operationCount: 0 });
});

it('SHOULD validate the ticker for its class BEFORE saving (spec 104 FR 25)', async () => {
  await setup.execute(input);

  expect(quoteSpies.validate).toHaveBeenCalledWith(InvestmentAssetClass.BR_STOCK, 'ITSA4');
  expect(quoteSpies.validate.mock.invocationCallOrder[0]).toBeLessThan(
    spies.createAsset.mock.invocationCallOrder[0],
  );
});

it('SHOULD NOT save the asset WHEN the ticker is not found', async () => {
  quoteSpies.validate.mockRejectedValue(
    new UnprocessableEntityException({ code: 'TICKER_NOT_FOUND' }),
  );

  await expect(setup.execute(input)).rejects.toBeInstanceOf(UnprocessableEntityException);
  expect(spies.createAsset).not.toHaveBeenCalled();
});

it('SHOULD store the sector read while validating the ticker as AUTO (spec 170)', async () => {
  quoteSpies.validate.mockResolvedValue({ sector: 'Financeiro' });

  await setup.execute(input);

  expect(spies.createAsset).toHaveBeenCalledWith(
    expect.objectContaining({ sector: 'Financeiro', sectorSource: InvestmentSectorSource.AUTO }),
  );
});

it('SHOULD save the asset without a sector WHEN the market data has none (spec 170)', async () => {
  await setup.execute(input);

  expect(spies.createAsset).toHaveBeenCalledWith(
    expect.objectContaining({ sector: null, sectorSource: null }),
  );
});
