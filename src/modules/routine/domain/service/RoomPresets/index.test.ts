import {
  DEFAULT_ROOM_COLOR,
  DEFAULT_ROOM_ICON,
  findRoomPresetByName,
  ROOM_PRESET_KEYS,
  roomPresetByKey,
  roomPresets,
} from './index';

describe('RoomPresets', () => {
  it('SHOULD list the 7 suggestions in seed order', () => {
    expect(ROOM_PRESET_KEYS).toEqual([
      'KITCHEN',
      'BATHROOM',
      'LIVING_ROOM',
      'BEDROOMS',
      'LAUNDRY',
      'YARD',
      'GARAGE',
    ]);
    expect(roomPresets('pt-BR').map((room) => room.name)).toEqual([
      'Cozinha',
      'Banheiro',
      'Sala',
      'Quartos',
      'Área de serviço',
      'Varanda/Quintal',
      'Garagem',
    ]);
    expect(roomPresets('en-US').map((room) => room.name)).toEqual([
      'Kitchen',
      'Bathroom',
      'Living room',
      'Bedrooms',
      'Laundry room',
      'Balcony/Yard',
      'Garage',
    ]);
  });

  it('SHOULD fall back to en-US for an unknown or missing locale', () => {
    expect(roomPresets('fr-FR')[0].name).toBe('Kitchen');
    expect(roomPresets()[0].name).toBe('Kitchen');
  });

  it('SHOULD keep the colors AND icons of the spec', () => {
    expect(roomPresets('en-US').map((room) => [room.key, room.color, room.icon])).toEqual([
      ['KITCHEN', '#C2410C', 'silverware-fork-knife'],
      ['BATHROOM', '#0E7490', 'shower'],
      ['LIVING_ROOM', '#6D28D9', 'sofa'],
      ['BEDROOMS', '#B42318', 'bed'],
      ['LAUNDRY', '#15803D', 'washing-machine'],
      ['YARD', '#047857', 'flower'],
      ['GARAGE', '#475467', 'garage'],
    ]);
    expect(DEFAULT_ROOM_COLOR).toBe('#475467');
    expect(DEFAULT_ROOM_ICON).toBe('home');
  });

  it('SHOULD match a name against the suggestions in EITHER locale, ignoring case and accents', () => {
    expect(findRoomPresetByName('  cozinha ')?.key).toBe('KITCHEN');
    expect(findRoomPresetByName('Kitchen')?.key).toBe('KITCHEN');
    expect(findRoomPresetByName('Área de serviço')?.key).toBe('LAUNDRY');
    expect(findRoomPresetByName('area de servico')?.key).toBe('LAUNDRY');
    expect(findRoomPresetByName('Laundry room')?.key).toBe('LAUNDRY');
    expect(findRoomPresetByName('Office')).toBeUndefined();
    expect(findRoomPresetByName('Garagem')).toEqual({
      color: '#475467',
      icon: 'garage',
      key: 'GARAGE',
    });
  });

  it('SHOULD read one suggestion by key in a locale', () => {
    expect(roomPresetByKey('BEDROOMS', 'pt-BR').name).toBe('Quartos');
    expect(roomPresetByKey('BEDROOMS').name).toBe('Bedrooms');
  });
});
