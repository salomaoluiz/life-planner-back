import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { analysisGroupSpies } from '@investment/application/service/AnalysisGroupSync/index.mocks';
import { quoteSpies } from '@investment/application/service/QuoteContext/index.mocks';
import { reviewAgendaSpies } from '@investment/application/service/ReviewAgendaSync/index.mocks';
import { assetFixture } from '@investment/domain/entity/mocks/investment.fixture';
import {
  InvestmentAssetClass,
  InvestmentAssetStatus,
  InvestmentSectorSource,
} from '@investment/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';
import { ValidationError } from '@shared/domain/error/ValidationError';
import { Decimal8 } from '@shared/infra/decimal';

import { mocks, setup, spies } from './index.mocks';

const base = { accessibleOwners: mocks.owners, id: mocks.asset.id };

beforeEach(() => {
  quoteSpies.validate.mockResolvedValue({ sector: null });
  quoteSpies.sectorOf.mockResolvedValue(null);
  spies.findAssetById.mockResolvedValue(mocks.detail);
  spies.findAssetByTicker.mockResolvedValue(undefined);
  spies.updateAsset.mockResolvedValue(mocks.asset);
});

it('SHOULD update the review agenda only when the status or the owner changes (spec 141)', async () => {
  await setup.execute({ ...base, name: 'Only the name' });
  expect(reviewAgendaSpies.reconcile).not.toHaveBeenCalled();

  await setup.execute({ ...base, status: InvestmentAssetStatus.ARCHIVED });
  expect(reviewAgendaSpies.reconcile).toHaveBeenCalledTimes(1);
});

it('SHOULD resync the groups only when the class or the owner changes (spec 142)', async () => {
  await setup.execute({ ...base, name: 'Only the name' });
  expect(analysisGroupSpies.onChanged).not.toHaveBeenCalled();

  await setup.execute({ ...base, assetClass: InvestmentAssetClass.BR_REIT, ticker: 'XPTO11' });
  expect(analysisGroupSpies.onChanged).toHaveBeenCalledWith(
    expect.objectContaining({ assetClass: InvestmentAssetClass.BR_REIT, id: mocks.asset.id }),
  );
});

it('SHOULD rename the asset AND return the refreshed view', async () => {
  const view = await setup.execute({ ...base, name: 'New name' });

  expect(spies.updateAsset).toHaveBeenCalledWith(
    expect.objectContaining({ id: mocks.asset.id, name: 'New name' }),
  );
  expect(view.asset.id).toBe(mocks.asset.id);
});

it('SHOULD accept a score of 0 (do not invest) AND clear it with null', async () => {
  await setup.execute({ ...base, score: 0 });
  await setup.execute({ ...base, score: null });

  expect(spies.updateAsset).toHaveBeenNthCalledWith(1, expect.objectContaining({ score: 0 }));
  expect(spies.updateAsset).toHaveBeenNthCalledWith(2, expect.objectContaining({ score: null }));
  await expect(setup.execute({ ...base, score: 101 })).rejects.toThrow(ValidationError);
});

it('SHOULD answer 404 for a missing asset or one the caller cannot reach', async () => {
  spies.findAssetById.mockResolvedValueOnce(undefined);
  await expect(setup.execute({ ...base, name: 'x' })).rejects.toBeInstanceOf(NotFoundException);

  spies.findAssetById.mockResolvedValueOnce({ ...mocks.detail, ownerId: 'someone-else' });
  await expect(setup.execute({ ...base, name: 'x' })).rejects.toBeInstanceOf(NotFoundException);
});

it('SHOULD answer 422 WHEN the asset belongs to an archived family', async () => {
  spies.findAssetById.mockResolvedValue({
    ...mocks.detail,
    owner: OwnerType.FAMILY,
    ownerId: 'fam',
  });

  await expect(
    setup.execute({
      accessibleOwners: [{ archived: true, owner: OwnerType.FAMILY, ownerId: 'fam' }],
      id: mocks.asset.id,
      name: 'x',
    }),
  ).rejects.toBeInstanceOf(UnprocessableEntityException);
});

it('SHOULD answer 403 WHEN the destination owner is not accessible AND check it is writable', async () => {
  await expect(
    setup.execute({ ...base, owner: OwnerType.FAMILY, ownerId: 'nope' }),
  ).rejects.toBeInstanceOf(ForbiddenException);
  await expect(
    setup.execute({
      accessibleOwners: [
        ...mocks.owners,
        { archived: true, owner: OwnerType.FAMILY, ownerId: 'fam' },
      ],
      id: mocks.asset.id,
      owner: OwnerType.FAMILY,
      ownerId: 'fam',
    }),
  ).rejects.toBeInstanceOf(UnprocessableEntityException);
});

it('SHOULD lock class and currency after the first operation', async () => {
  spies.findAssetById.mockResolvedValue(mocks.detailWithOperation);

  await expect(
    setup.execute({ ...base, assetClass: InvestmentAssetClass.FIXED_INCOME }),
  ).rejects.toThrow(
    new UnprocessableEntityException("Class and currency can't change after the first operation"),
  );
  await expect(
    setup.execute({ ...base, assetClass: InvestmentAssetClass.FOREIGN_STOCK }),
  ).rejects.toBeInstanceOf(UnprocessableEntityException);
  await expect(setup.execute({ ...base, currency: 'USD' })).rejects.toBeInstanceOf(
    UnprocessableEntityException,
  );
  await expect(
    setup.execute({ ...base, assetClass: InvestmentAssetClass.BR_REIT, currency: 'USD' }),
  ).rejects.toBeInstanceOf(UnprocessableEntityException);
  await expect(
    setup.execute({ ...base, assetClass: mocks.asset.assetClass, currency: 'BRL', name: 'ok' }),
  ).resolves.toBeDefined();
});

it('SHOULD swap Ações and FIIs even WITH operations, validating the ticker for the new class (spec 111)', async () => {
  spies.findAssetById.mockResolvedValue(mocks.detailWithOperation);

  await setup.execute({ ...base, assetClass: InvestmentAssetClass.BR_REIT });

  expect(quoteSpies.validate).toHaveBeenCalledWith('BR_REIT', mocks.asset.ticker);
  expect(spies.updateAsset).toHaveBeenCalledWith(
    expect.objectContaining({ assetClass: 'BR_REIT', id: mocks.asset.id }),
  );

  spies.findAssetById.mockResolvedValue({
    ...mocks.detailWithOperation,
    assetClass: InvestmentAssetClass.BR_REIT,
  });
  await setup.execute({ ...base, assetClass: InvestmentAssetClass.BR_STOCK });

  expect(spies.updateAsset).toHaveBeenLastCalledWith(
    expect.objectContaining({ assetClass: 'BR_STOCK' }),
  );
});

it('SHOULD write nothing WHEN the swapped class does not match the ticker (spec 111)', async () => {
  spies.findAssetById.mockResolvedValue(mocks.detailWithOperation);
  quoteSpies.validate.mockRejectedValue(new UnprocessableEntityException('TICKER_CLASS_MISMATCH'));

  await expect(
    setup.execute({ ...base, assetClass: InvestmentAssetClass.BR_REIT }),
  ).rejects.toBeInstanceOf(UnprocessableEntityException);
  expect(spies.updateAsset).not.toHaveBeenCalled();
});

it('SHOULD change class and currency while there are no operations', async () => {
  await setup.execute({ ...base, assetClass: InvestmentAssetClass.FOREIGN_STOCK, currency: 'USD' });

  expect(spies.updateAsset).toHaveBeenCalledWith(
    expect.objectContaining({ assetClass: 'FOREIGN_STOCK', currency: 'USD' }),
  );
});

it('SHOULD require a ticker for a ticker class even WHEN clearing it', async () => {
  await expect(setup.execute({ ...base, ticker: null })).rejects.toBeInstanceOf(ValidationError);

  spies.findAssetById.mockResolvedValue({ ...mocks.detail, ticker: 'ITSA4' });
  await expect(
    setup.execute({ ...base, assetClass: InvestmentAssetClass.PRIVATE, ticker: null }),
  ).resolves.toBeDefined();
});

it('SHOULD answer 409 WHEN another asset of the owner has the new ticker', async () => {
  spies.findAssetByTicker.mockResolvedValue(assetFixture({ ticker: 'VALE3' }));

  await expect(setup.execute({ ...base, ticker: 'vale3' })).rejects.toBeInstanceOf(
    ConflictException,
  );
});

it('SHOULD re-check the ticker WHEN only the owner changes AND skip it for an unchanged ticker', async () => {
  const owners = [...mocks.owners, { owner: OwnerType.FAMILY, ownerId: 'fam' }];

  await setup.execute({
    accessibleOwners: owners,
    id: mocks.asset.id,
    owner: OwnerType.FAMILY,
    ownerId: 'fam',
  });
  expect(spies.findAssetByTicker).toHaveBeenCalledWith(OwnerType.FAMILY, 'fam', 'ITSA4');

  spies.findAssetByTicker.mockClear();
  await setup.execute({ ...base, ticker: 'ITSA4' });
  await setup.execute({ ...base, name: 'again' });
  expect(spies.findAssetByTicker).not.toHaveBeenCalled();
});

it('SHOULD ignore the asset itself as a ticker clash', async () => {
  spies.findAssetByTicker.mockResolvedValue({ ...mocks.asset });

  await expect(setup.execute({ ...base, ticker: 'NEW1' })).resolves.toBeDefined();
});

it('SHOULD stamp the archive day once AND clear it on reactivation', async () => {
  await setup.execute({ ...base, status: InvestmentAssetStatus.ARCHIVED });
  expect(spies.updateAsset.mock.calls[0][0].archivedAt).toBeInstanceOf(Date);

  spies.findAssetById.mockResolvedValue({
    ...mocks.detail,
    status: InvestmentAssetStatus.ARCHIVED,
  });
  await setup.execute({ ...base, status: InvestmentAssetStatus.ARCHIVED });
  expect(spies.updateAsset.mock.calls[1][0].archivedAt).toBeUndefined();

  await setup.execute({ ...base, status: InvestmentAssetStatus.ACTIVE });
  expect(spies.updateAsset.mock.calls[2][0].archivedAt).toBeNull();
});

it('SHOULD reject an empty update AND an owner without ownerId', async () => {
  await expect(setup.execute(base)).rejects.toBeInstanceOf(ValidationError);
  await expect(setup.execute({ ...base, owner: OwnerType.USER })).rejects.toBeInstanceOf(
    ValidationError,
  );
});

it('SHOULD fall back to the updated asset WHEN the re-read finds nothing', async () => {
  spies.findAssetById.mockResolvedValueOnce(mocks.detail).mockResolvedValueOnce(undefined);

  await expect(setup.execute({ ...base, name: 'x' })).resolves.toMatchObject({ operationCount: 0 });
});

it('SHOULD validate the new ticker WHEN the ticker changes (spec 104 FR 25)', async () => {
  await setup.execute({ ...base, ticker: 'HGLG11' });

  expect(quoteSpies.validate).toHaveBeenCalledWith(mocks.detail.assetClass, 'HGLG11');
});

it('SHOULD NOT call the quote source WHEN only the name changes', async () => {
  await setup.execute({ ...base, name: 'Renamed' });

  expect(quoteSpies.validate).not.toHaveBeenCalled();
});

it('SHOULD NOT update WHEN the new ticker is rejected', async () => {
  quoteSpies.validate.mockRejectedValue(
    new UnprocessableEntityException({ code: 'TICKER_NOT_FOUND' }),
  );

  await expect(setup.execute({ ...base, ticker: 'XYZW9' })).rejects.toBeInstanceOf(
    UnprocessableEntityException,
  );
  expect(spies.updateAsset).not.toHaveBeenCalled();
});

it('SHOULD refuse to reactivate an origin whose conversion still exists (spec 112 FR 21)', async () => {
  spies.findAssetById.mockResolvedValue({
    ...mocks.detail,
    status: InvestmentAssetStatus.ARCHIVED,
  });
  spies.findConversionsByAssetIds.mockResolvedValue([
    {
      cashAmount: null,
      cashReferenceUnitValue: null,
      date: '2026-10-15',
      fromAssetId: mocks.asset.id,
      fromTicker: 'BCFF11',
      id: 'conv-1',
      locked: false,
      ratioFrom: Decimal8.parse('1'),
      ratioTo: Decimal8.parse('1'),
      toAssetId: 'dest',
      toTicker: 'BTHF11',
    },
  ]);

  await expect(
    setup.execute({ ...base, status: InvestmentAssetStatus.ACTIVE }),
  ).rejects.toMatchObject({
    response: {
      message: 'This asset was converted into BTHF11. Delete the conversion to reactivate it.',
    },
  });
  expect(spies.updateAsset).not.toHaveBeenCalled();
});

it('SHOULD reactivate an archived asset that came from a conversion (it is the destination)', async () => {
  spies.findAssetById.mockResolvedValue({
    ...mocks.detail,
    status: InvestmentAssetStatus.ARCHIVED,
  });
  spies.findConversionsByAssetIds.mockResolvedValue([
    {
      cashAmount: null,
      cashReferenceUnitValue: null,
      date: '2026-10-15',
      fromAssetId: 'origin',
      fromTicker: 'BCFF11',
      id: 'conv-1',
      locked: false,
      ratioFrom: Decimal8.parse('1'),
      ratioTo: Decimal8.parse('1'),
      toAssetId: mocks.asset.id,
      toTicker: 'BTHF11',
    },
  ]);

  await setup.execute({ ...base, status: InvestmentAssetStatus.ACTIVE });

  expect(spies.updateAsset).toHaveBeenCalled();
});

describe('sector (spec 170)', () => {
  const manual = {
    ...mocks.detail,
    sector: 'Meu setor',
    sectorSource: InvestmentSectorSource.MANUAL,
  };
  const auto = { ...mocks.detail, sector: 'Financeiro', sectorSource: InvestmentSectorSource.AUTO };

  it('SHOULD store a string as the MANUAL sector (trimmed) AND clear both columns with null', async () => {
    await setup.execute({ ...base, sector: '  Bancos  ' });
    await setup.execute({ ...base, sector: null });

    expect(spies.updateAsset).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ sector: 'Bancos', sectorSource: InvestmentSectorSource.MANUAL }),
    );
    expect(spies.updateAsset).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ sector: null, sectorSource: null }),
    );
  });

  it('SHOULD refuse a sector over 60 characters, an empty one AND sector with sectorAuto', async () => {
    await expect(setup.execute({ ...base, sector: 'x'.repeat(61) })).rejects.toThrow(
      ValidationError,
    );
    await expect(setup.execute({ ...base, sector: '   ' })).rejects.toThrow(ValidationError);
    await expect(setup.execute({ ...base, sector: 'A', sectorAuto: true })).rejects.toThrow(
      ValidationError,
    );
  });

  it('SHOULD re-read the automatic sector WHEN the ticker changes AND the sector is not manual', async () => {
    spies.findAssetById.mockResolvedValue(auto);
    quoteSpies.validate.mockResolvedValue({ sector: 'Utilidades públicas' });

    await setup.execute({ ...base, ticker: 'TAEE11' });

    expect(spies.updateAsset).toHaveBeenCalledWith(
      expect.objectContaining({
        sector: 'Utilidades públicas',
        sectorSource: InvestmentSectorSource.AUTO,
      }),
    );
  });

  it('SHOULD drop a stale automatic sector WHEN the new ticker has none', async () => {
    spies.findAssetById.mockResolvedValue(auto);

    await setup.execute({ ...base, ticker: 'TAEE11' });

    expect(spies.updateAsset).toHaveBeenCalledWith(
      expect.objectContaining({ sector: null, sectorSource: null }),
    );
  });

  it('SHOULD keep a MANUAL sector WHEN the ticker changes', async () => {
    spies.findAssetById.mockResolvedValue(manual);
    quoteSpies.validate.mockResolvedValue({ sector: 'Utilidades públicas' });

    await setup.execute({ ...base, ticker: 'TAEE11' });

    const [params] = spies.updateAsset.mock.calls[0];

    expect(params).not.toHaveProperty('sector');
    expect(params).not.toHaveProperty('sectorSource');
  });

  it('SHOULD leave the sector alone WHEN neither the ticker nor the class changes', async () => {
    spies.findAssetById.mockResolvedValue(auto);

    await setup.execute({ ...base, name: 'Only the name' });

    const [params] = spies.updateAsset.mock.calls[0];

    expect(params).not.toHaveProperty('sector');
    expect(quoteSpies.sectorOf).not.toHaveBeenCalled();
  });

  it('SHOULD drop the manual value AND run the automatic step again WITH sectorAuto', async () => {
    spies.findAssetById.mockResolvedValue(manual);
    quoteSpies.sectorOf.mockResolvedValue('Financeiro');

    await setup.execute({ ...base, sectorAuto: true });

    expect(quoteSpies.sectorOf).toHaveBeenCalledWith(mocks.detail.assetClass, mocks.detail.ticker);
    expect(quoteSpies.validate).not.toHaveBeenCalled();
    expect(spies.updateAsset).toHaveBeenCalledWith(
      expect.objectContaining({ sector: 'Financeiro', sectorSource: InvestmentSectorSource.AUTO }),
    );
  });
});
