import { TripChecklistGroup } from '@travel/domain/enum';

import { templateFromTrip } from './index';

function item(travelerId: null | string, title = 'Passaporte') {
  return {
    daysBefore: 90,
    group: TripChecklistGroup.DOCUMENTS,
    notes: null,
    title,
    titleKey: title.toLowerCase(),
    travelerId,
  };
}

describe('templateFromTrip', () => {
  it('SHOULD merge the same item of 3 travelers into one perTraveler item', () => {
    expect(templateFromTrip([item('a'), item('b'), item('c')])).toEqual([
      {
        daysBefore: 90,
        group: TripChecklistGroup.DOCUMENTS,
        notes: null,
        perTraveler: true,
        title: 'Passaporte',
      },
    ]);
  });
  it('SHOULD keep a single-responsible or shared item as not perTraveler', () => {
    const result = templateFromTrip([item('a'), item(null, 'Seguro')]);

    expect(result.map((entry) => entry.perTraveler)).toEqual([false, false]);
  });
});
