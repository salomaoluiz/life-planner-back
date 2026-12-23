import { sectorKey, sectorLabel } from '@investment/domain/service/SectorLabels';

describe('sectorLabel', () => {
  it('SHOULD translate a known brapi name, ignoring case and spaces', () => {
    expect(sectorLabel('Finance')).toBe('Financeiro');
    expect(sectorLabel('  utilities ')).toBe('Utilidades públicas');
    expect(sectorLabel('Energy Minerals')).toBe('Petróleo e minerais energéticos');
  });

  it('SHOULD return an unknown name as received (trimmed, at most 60 characters)', () => {
    expect(sectorLabel(' Fake Sector ')).toBe('Fake Sector');
    expect(sectorLabel('x'.repeat(80))).toHaveLength(60);
  });
});

describe('sectorKey', () => {
  it('SHOULD ignore case, accents and repeated spaces', () => {
    expect(sectorKey('Bancos')).toBe(sectorKey(' bancos '));
    expect(sectorKey('Energia elétrica')).toBe(sectorKey('ENERGIA  ELETRICA'));
    expect(sectorKey('Energia')).not.toBe(sectorKey('Bancos'));
  });
});
