import {
  linkedItemIds,
  StockSnapshots,
  toConsumptionOutput,
  toHomeLinks,
  toLinkLiteOutput,
  toLinksOutput,
} from '@api/routine/v1/routine-output';
import { RoutineTaskStockLink } from '@routine/domain/entity/RoutineTaskStockLink';

function item(id: string, quantity: number, extra: Record<string, unknown> = {}) {
  return {
    description: `Item ${id}`,
    id,
    owner: 'USER',
    ownerId: 'user-1',
    quantity,
    unit: 'kilogram',
    ...extra,
  };
}
function link(itemId: string, quantity: number, unit: RoutineTaskStockLink['unit'] = 'kilogram') {
  return { itemId, position: 0, quantity, unit };
}

const snapshots = new Map([
  [
    'low',
    item('low', 0.4, {
      forecastEmptyDate: new Date('2027-01-05T00:00:00.000Z'),
      forecastStatus: 'INSUFFICIENT_DATA',
    }),
  ],
  [
    'ok',
    item('ok', 5, {
      forecastEmptyDate: new Date('2027-01-05T00:00:00.000Z'),
      forecastStatus: 'SCHEDULED',
    }),
  ],
  ['out', item('out', 0)],
  ['paused', item('paused', 5, { unit: 'liter' })],
]) as unknown as StockSnapshots;
const links = [
  link('ok', 0.2),
  link('low', 0.2),
  link('out', 0.2),
  link('paused', 1),
  link('gone', 1),
];

describe('routine stock output', () => {
  it('SHOULD print quantities with 3 places, the state and the forecast only when the forecast is real', () => {
    const result = toLinksOutput(links, snapshots);

    expect(result.map((entry) => [entry.itemId, entry.state])).toEqual([
      ['ok', 'OK'],
      ['low', 'LOW'],
      ['out', 'OUT'],
      ['paused', 'PAUSED'],
    ]);
    expect(result[0]).toEqual({
      description: 'Item ok',
      forecastEmptyDate: '2027-01-05',
      itemId: 'ok',
      quantity: '0.200',
      state: 'OK',
      stockQuantity: '5.000',
      timesLeft: 25,
      unit: 'kilogram',
    });
    expect(result[1].forecastEmptyDate).toBeNull();
  });

  it('SHOULD leave out an unreadable item AND the forecast of the lite view', () => {
    expect(
      toLinkLiteOutput(links, snapshots).every((entry) => !('forecastEmptyDate' in entry)),
    ).toBe(true);
    expect(toLinksOutput([link('gone', 1)], snapshots)).toEqual([]);
  });

  it('SHOULD show the home only the items that are low or out', () => {
    expect(toHomeLinks(links, snapshots)).toEqual([
      { itemId: 'low', state: 'LOW' },
      { itemId: 'out', state: 'OUT' },
    ]);
  });

  it('SHOULD list every linked item once', () => {
    expect(linkedItemIds([{ stockLinks: links }, { stockLinks: [link('ok', 1)] }])).toEqual([
      'ok',
      'low',
      'out',
      'paused',
      'gone',
    ]);
  });

  it('SHOULD answer the consumption in link order with the skips of the person and of the stock', () => {
    const result = toConsumptionOutput({
      links: [link('ok', 0.2), link('low', 0.2), link('out', 0.2)],
      results: [
        {
          consumed: 0,
          description: '',
          fromExpiredLot: false,
          itemId: 'out',
          outOfStock: true,
          remaining: 0,
          requested: 0.2,
          skipped: 'MISSING',
          unit: 'kilogram' as never,
        },
        {
          consumed: 0.2,
          description: 'Item ok',
          fromExpiredLot: true,
          itemId: 'ok',
          outOfStock: false,
          remaining: 4.8,
          requested: 0.2,
          unit: 'kilogram' as never,
        },
      ],
      skipped: [{ itemId: 'low' }],
      snapshots,
    });

    expect(result.map((entry) => [entry.itemId, entry.skipped ?? null, entry.consumed])).toEqual([
      ['ok', null, '0.200'],
      ['low', 'USER', '0.000'],
      ['out', 'MISSING', '0.000'],
    ]);
    expect(result[1]).toMatchObject({
      description: 'Item low',
      remaining: '0.400',
      requested: '0.200',
    });
    expect(result[2].description).toBe('Item out');
  });
});
