import { NotFoundException } from '@nestjs/common';

import {
  accessibleOwners,
  archivedOwners,
  catalogRepositoryMock,
  item,
  stockRepositoryMock,
} from '@stock/application/mocks/stock.mocks';

import { loadItemFor, reloadView } from './index';

const stock = stockRepositoryMock();
const catalog = catalogRepositoryMock();

beforeEach(() => {
  jest.clearAllMocks();
  stock.findById.mockResolvedValue(item());
});

describe('loadItemFor', () => {
  it('SHOULD return a readable item', async () => {
    expect((await loadItemFor(stock as never, accessibleOwners, 'item', false)).id).toBe('item');
  });

  it('SHOULD answer 404 WHEN the item is missing or belongs to someone else', async () => {
    stock.findById.mockResolvedValueOnce(undefined);
    await expect(loadItemFor(stock as never, accessibleOwners, 'x', false)).rejects.toThrow(
      NotFoundException,
    );

    stock.findById.mockResolvedValueOnce(item([], (f) => f.withOwnerId('stranger')));
    await expect(loadItemFor(stock as never, accessibleOwners, 'x', false)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('SHOULD answer 422 for a write on an archived family (spec 042)', async () => {
    stock.findById.mockResolvedValue(
      item([], (f) => f.withOwner('FAMILY' as never).withOwnerId('family-id')),
    );

    await expect(loadItemFor(stock as never, archivedOwners, 'item', true)).rejects.toMatchObject({
      status: 422,
    });
    await expect(loadItemFor(stock as never, archivedOwners, 'item', false)).resolves.toBeDefined();
  });
});

describe('reloadView', () => {
  it('SHOULD build the detail view of the item', async () => {
    const view = await reloadView(stock as never, catalog as never, 'item', new Date('2026-11-10'));

    expect(stock.findById).toHaveBeenCalledWith('item', true);
    expect(view.item.id).toBe('item');
  });

  it('SHOULD answer 404 WHEN the item vanished', async () => {
    stock.findById.mockResolvedValue(undefined);

    await expect(reloadView(stock as never, catalog as never, 'item')).rejects.toThrow(
      NotFoundException,
    );
  });
});
