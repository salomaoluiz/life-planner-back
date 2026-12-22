// Spec 170 FR 24: pt-BR labels for the sector names brapi sends (English, TradingView style). Unknown names stay as
// received; the result is always at most SECTOR_MAX characters.
export const SECTOR_MAX = 60;

const LABELS: Record<string, string> = {
  'commercial services': 'Serviços comerciais',
  communications: 'Comunicações',
  'consumer durables': 'Bens duráveis',
  'consumer non-durables': 'Bens não duráveis',
  'consumer services': 'Serviços ao consumidor',
  'distribution services': 'Serviços de distribuição',
  'electronic technology': 'Tecnologia eletrônica',
  'energy minerals': 'Petróleo e minerais energéticos',
  finance: 'Financeiro',
  'health services': 'Serviços de saúde',
  'health technology': 'Tecnologia de saúde',
  'industrial services': 'Serviços industriais',
  miscellaneous: 'Diversos',
  'non-energy minerals': 'Mineração e siderurgia',
  'process industries': 'Indústrias de processo',
  'producer manufacturing': 'Bens de capital',
  'retail trade': 'Varejo',
  'technology services': 'Serviços de tecnologia',
  transportation: 'Transporte',
  utilities: 'Utilidades públicas',
};

// Case and accent insensitive key used to compare sectors ("Bancos" = "bancos" = "Bâncos").
export function sectorKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}
export function sectorLabel(raw: string): string {
  const text = raw.trim();

  return LABELS[text.toLowerCase()] ?? text.slice(0, SECTOR_MAX);
}
