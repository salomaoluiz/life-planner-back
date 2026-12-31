import { reportBody, reportText, reportTitle } from './index';

const week = {
  description: '',
  done: 34,
  mine: 100,
  missed: 5,
  ownerName: 'Silva family',
  periodEnd: '2026-12-27',
  periodStart: '2026-12-21',
  reportKind: 'WEEK' as const,
  reportRate: 87,
};

describe('reportText', () => {
  it('SHOULD write the week and the family line in both locales', () => {
    expect(reportText(week, 'en-US')).toEqual({
      body: 'Silva family: 87% (34 done, 5 missed). You: 100%.',
      title: 'Routines: week of Dec 21–27',
    });
    expect(reportText({ ...week, ownerName: 'Família Silva' }, 'pt-BR')).toEqual({
      body: 'Família Silva: 87% (34 feitas, 5 perdidas). Você: 100%.',
      title: 'Rotinas: semana de 21 a 27 dez',
    });
  });

  it('SHOULD write the month title in both locales', () => {
    const month = {
      ...week,
      periodEnd: '2026-12-31',
      periodStart: '2026-12-01',
      reportKind: 'MONTH' as const,
    };

    expect(reportTitle(month, 'en-US')).toBe('Routines: December');
    expect(reportTitle(month, 'pt-BR')).toBe('Rotinas: dezembro');
  });

  it('SHOULD write the personal line without the You part', () => {
    const personal = {
      ...week,
      done: 24,
      mine: null,
      missed: 2,
      ownerName: undefined,
      reportRate: 92,
    };

    expect(reportBody(personal, 'en-US')).toBe('Personal: 92% (24 done, 2 missed).');
    expect(reportBody(personal, 'pt-BR')).toBe('Pessoal: 92% (24 feitas, 2 perdidas).');
  });

  it('SHOULD show a dash for a missing rate AND a missing own rate', () => {
    expect(reportBody({ ...week, mine: null }, 'en-US')).toBe(
      'Silva family: 87% (34 done, 5 missed). You: —.',
    );
    expect(reportBody({ ...week, reportRate: null }, 'pt-BR')).toContain(': — (34 feitas');
  });

  it('SHOULD label a week that crosses the month AND a week at the month edge', () => {
    const cross = { ...week, periodEnd: '2027-01-03', periodStart: '2026-12-28' };
    const edge = { ...week, periodEnd: '2027-01-31', periodStart: '2027-01-25' };

    expect(reportTitle(cross, 'en-US')).toBe('Routines: week of Dec 28–Jan 3');
    expect(reportTitle(cross, 'pt-BR')).toBe('Rotinas: semana de 28 dez a 3 jan');
    expect(reportTitle(edge, 'en-US')).toBe('Routines: week of Jan 25–31');
  });

  it('SHOULD count a missing done or missed total as zero', () => {
    const empty = { ...week, done: undefined, missed: undefined };

    expect(reportBody(empty, 'en-US')).toContain('(0 done, 0 missed)');
    expect(reportBody(empty, 'pt-BR')).toContain('(0 feitas, 0 perdidas)');
  });
});
