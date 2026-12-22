import { InvestmentAssetClass, InvestmentSectorSource } from '@investment/domain/enum';

import { brapiSpies, chainSpies, setup, spies } from './index.mocks';

const stock = InvestmentAssetClass.BR_STOCK;

describe('BackfillAssetSectorsUseCase', () => {
  it('SHOULD fill an AUTO sector WITH one call per distinct ticker as a JOB', async () => {
    spies.findAssetsWithoutSector.mockResolvedValue([
      { assetClass: stock, id: 'a-1', ticker: 'ITSA4' },
      { assetClass: stock, id: 'a-2', ticker: 'ITSA4' },
      { assetClass: stock, id: 'a-3', ticker: 'TAEE11' },
    ]);
    brapiSpies.getListings.mockImplementation(async (ticker: string) => ({
      [ticker]: { kind: 'STOCK', sector: ticker === 'ITSA4' ? 'Finance' : 'Fake Sector' },
    }));

    await expect(setup.execute()).resolves.toEqual({ filled: 3, skipped: 0, stopped: false });
    expect(brapiSpies.getListings).toHaveBeenCalledTimes(2);
    expect(chainSpies.callProvider).toHaveBeenCalledWith('BRAPI', 'JOB', expect.any(Function));
    expect(spies.updateAsset).toHaveBeenCalledWith({
      id: 'a-1',
      sector: 'Financeiro',
      sectorSource: InvestmentSectorSource.AUTO,
    });
    expect(spies.updateAsset).toHaveBeenCalledWith({
      id: 'a-3',
      sector: 'Fake Sector',
      sectorSource: InvestmentSectorSource.AUTO,
    });
  });

  it('SHOULD only read assets without a sector (the repository filter) AND write nothing when there are none', async () => {
    spies.findAssetsWithoutSector.mockResolvedValue([]);

    await expect(setup.execute()).resolves.toEqual({ filled: 0, skipped: 0, stopped: false });
    expect(brapiSpies.getListings).not.toHaveBeenCalled();
    expect(spies.updateAsset).not.toHaveBeenCalled();
  });

  it('SHOULD skip a ticker with no sector OR whose call fails, AND keep going', async () => {
    spies.findAssetsWithoutSector.mockResolvedValue([
      { assetClass: stock, id: 'a-1', ticker: 'AAA3' },
      { assetClass: stock, id: 'a-2', ticker: 'BBB3' },
      { assetClass: stock, id: 'a-3', ticker: 'CCC3' },
    ]);
    brapiSpies.getListings
      .mockResolvedValueOnce({ AAA3: { kind: 'STOCK', sector: null } })
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce({ CCC3: { kind: 'STOCK', sector: 'Utilities' } });

    await expect(setup.execute()).resolves.toEqual({ filled: 1, skipped: 2, stopped: false });
    expect(spies.updateAsset).toHaveBeenCalledTimes(1);
  });

  it('SHOULD stop at the job quota threshold keeping what was already filled', async () => {
    spies.findAssetsWithoutSector.mockResolvedValue([
      { assetClass: stock, id: 'a-1', ticker: 'AAA3' },
      { assetClass: stock, id: 'a-2', ticker: 'BBB3' },
    ]);
    chainSpies.callProvider
      .mockImplementationOnce(async (_provider, _caller, fn) => fn())
      .mockResolvedValueOnce(undefined);
    brapiSpies.getListings.mockResolvedValueOnce({ AAA3: { kind: 'STOCK', sector: 'Finance' } });

    await expect(setup.execute()).resolves.toEqual({ filled: 1, skipped: 0, stopped: true });
    expect(brapiSpies.getListings).toHaveBeenCalledTimes(1);
  });
});
