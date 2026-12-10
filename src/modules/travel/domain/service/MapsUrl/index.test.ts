import { mapsUrlForPlace } from './index';

describe('mapsUrlForPlace', () => {
  it('SHOULD return the saved link', () => {
    expect(
      mapsUrlForPlace({ address: null, mapsUrl: 'https://maps.app.goo.gl/x', name: 'Lello' }),
    ).toBe('https://maps.app.goo.gl/x');
  });

  it('SHOULD search by name only', () => {
    expect(mapsUrlForPlace({ address: null, mapsUrl: null, name: 'Livraria Lello' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=Livraria%20Lello',
    );
  });

  it('SHOULD join name, address, destination and country AND skip blanks', () => {
    expect(
      mapsUrlForPlace(
        { address: ' Rua das Flores 1 ', mapsUrl: null, name: 'Lello' },
        { country: 'Portugal', destination: '  ' },
      ),
    ).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Lello, Rua das Flores 1, Portugal')}`,
    );
  });
});
