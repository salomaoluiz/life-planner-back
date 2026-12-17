import InvestmentReinvestmentSettingsEntity from '@finance/domain/entity/InvestmentReinvestmentSettingsEntity';
import { FinanceInboxStatus } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { mocks, setup } from './index.mocks';

function discardedItem(amount: number) {
  return {
    amount,
    discardedAmount: amount,
    id: 'discarded-1',
    status: FinanceInboxStatus.DISCARDED,
  };
}
function openItem(amount: number) {
  return {
    amount,
    discardedAmount: null,
    id: 'open-1',
    status: FinanceInboxStatus.OPEN,
  };
}
function recordedItem(amount: number) {
  return {
    amount,
    discardedAmount: null,
    id: 'recorded-1',
    status: FinanceInboxStatus.RECORDED,
  };
}

describe('settings off (FR 15)', () => {
  it('SHOULD do nothing WHEN the owner has no settings row', async () => {
    mocks.inboxRepository.findReinvestmentForSync.mockResolvedValue({
      items: [],
      settings: undefined,
    });

    await expect(setup.execute(mocks.createInput())).resolves.toBeNull();
    expect(mocks.inboxRepository.createInboxItem).not.toHaveBeenCalled();
    expect(mocks.inboxRepository.updateInboxItem).not.toHaveBeenCalled();
    expect(mocks.inboxRepository.deleteInboxItem).not.toHaveBeenCalled();
  });

  it('SHOULD do nothing WHEN reinvestment is disabled', async () => {
    mocks.inboxRepository.findReinvestmentForSync.mockResolvedValue({
      items: [openItem(15000)],
      settings: new InvestmentReinvestmentSettingsEntity({
        ...mocks.settingsOn,
        enabled: false,
      }),
    });

    await expect(setup.execute(mocks.createInput())).resolves.toBeNull();
    expect(mocks.inboxRepository.updateInboxItem).not.toHaveBeenCalled();
  });

  it('SHOULD lock the settings with the month items in ONE read (FR 15)', async () => {
    await setup.execute(mocks.createInput());

    expect(mocks.inboxRepository.findReinvestmentForSync).toHaveBeenCalledWith({
      month: '2026-12-01',
      owner: OwnerType.USER,
      ownerId: 'user-1',
    });
  });
});

describe('acceptance criteria 1-5', () => {
  it('AC1: creates the rounded-up item for the first received income AND updates it for the second', async () => {
    await setup.execute(mocks.createInput());

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith({
      accountId: 'account-1',
      amount: 15000,
      categoryId: 'category-1',
      currency: 'BRL',
      date: '2026-12-31',
      description: 'Reinvestimento dez/2026',
      kind: 'EXPENSE',
      missingFxCount: 0,
      month: '2026-12-01',
      owner: OwnerType.USER,
      ownerId: 'user-1',
      source: 'REINVESTMENT',
    });

    mocks.inboxRepository.findReinvestmentForSync.mockResolvedValue({
      items: [openItem(15000)],
      settings: mocks.settingsOn,
    });

    await setup.execute({ ...mocks.createInput(), totalCents: 28000 });

    expect(mocks.inboxRepository.updateInboxItem).toHaveBeenCalledWith('open-1', {
      accountId: 'account-1',
      amount: 30000,
      categoryId: 'category-1',
      description: 'Reinvestimento dez/2026',
      missingFxCount: 0,
    });
    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledTimes(1);
  });

  it('AC2: unmarking an income lowers the open item AND deleting both removes it', async () => {
    mocks.inboxRepository.findReinvestmentForSync.mockResolvedValue({
      items: [openItem(30000)],
      settings: mocks.settingsOn,
    });

    await setup.execute({ ...mocks.createInput(), totalCents: 12000 });

    expect(mocks.inboxRepository.updateInboxItem).toHaveBeenCalledWith(
      'open-1',
      expect.objectContaining({ amount: 15000 }),
    );

    await setup.execute({ ...mocks.createInput(), totalCents: 0 });

    expect(mocks.inboxRepository.deleteInboxItem).toHaveBeenCalledWith('open-1');
    expect(mocks.inboxRepository.updateInboxItem).toHaveBeenCalledTimes(1);
  });

  it('AC3: creates a top-up item after the month was recorded AND never touches the recorded item', async () => {
    mocks.inboxRepository.findReinvestmentForSync.mockResolvedValue({
      items: [recordedItem(30000)],
      settings: mocks.settingsOn,
    });

    await setup.execute({ ...mocks.createInput(), totalCents: 31000 });

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 5000,
        description: 'Reinvestimento dez/2026 (complemento)',
        source: 'REINVESTMENT',
      }),
    );
    expect(mocks.inboxRepository.updateInboxItem).not.toHaveBeenCalled();
    expect(mocks.inboxRepository.deleteInboxItem).not.toHaveBeenCalled();
  });

  it('AC3: uses the English description AND top-up suffix with the en-US locale', async () => {
    mocks.inboxRepository.findReinvestmentForSync.mockResolvedValue({
      items: [recordedItem(15000)],
      settings: mocks.settingsOn,
    });

    await setup.execute({
      ...mocks.createInput(),
      locale: 'en-US',
      month: '2026-12',
      totalCents: 28000,
    });

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Reinvestment Dec 2026 (top-up)' }),
    );
  });

  it('AC4: stores the missing FX count on the item (FR 11)', async () => {
    await setup.execute({ ...mocks.createInput(), missingFxCount: 1, totalCents: 5000 });

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 5000, missingFxCount: 1 }),
    );
  });

  it('AC5: creates the item for a family owner', async () => {
    const familySettings = new InvestmentReinvestmentSettingsEntity({
      ...mocks.settingsOn,
      owner: OwnerType.FAMILY,
      ownerId: 'family-1',
    });

    mocks.inboxRepository.findReinvestmentForSync.mockResolvedValue({
      items: [],
      settings: familySettings,
    });

    await setup.execute({
      ...mocks.createInput(),
      owner: OwnerType.FAMILY,
      ownerId: 'family-1',
    });

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ owner: OwnerType.FAMILY, ownerId: 'family-1' }),
    );
  });

  it('AC5: a family with reinvestment off gets nothing', async () => {
    mocks.inboxRepository.findReinvestmentForSync.mockResolvedValue({
      items: [],
      settings: undefined,
    });

    await setup.execute({
      ...mocks.createInput(),
      owner: OwnerType.FAMILY,
      ownerId: 'family-1',
      totalCents: 30000,
    });

    expect(mocks.inboxRepository.createInboxItem).not.toHaveBeenCalled();
  });
});

describe('discarded block and top-up threshold (FR 9/14/15)', () => {
  it('SHOULD stay blocked WHEN the desired amount equals the discarded amount', async () => {
    mocks.inboxRepository.findReinvestmentForSync.mockResolvedValue({
      items: [discardedItem(20000)],
      settings: mocks.settingsOn,
    });

    await expect(setup.execute({ ...mocks.createInput(), totalCents: 20000 })).resolves.toBeNull();
    expect(mocks.inboxRepository.createInboxItem).not.toHaveBeenCalled();
  });

  it('SHOULD create a new item WHEN the desired amount exceeds the discarded amount', async () => {
    mocks.inboxRepository.findReinvestmentForSync.mockResolvedValue({
      items: [discardedItem(20000)],
      settings: mocks.settingsOn,
    });

    await setup.execute({ ...mocks.createInput(), totalCents: 25000 });

    expect(mocks.inboxRepository.createInboxItem).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 25000 }),
    );
  });

  it('SHOULD block a recorded-only month WHEN the desired amount is <= 0', async () => {
    mocks.inboxRepository.findReinvestmentForSync.mockResolvedValue({
      items: [recordedItem(30000)],
      settings: mocks.settingsOn,
    });

    await expect(setup.execute({ ...mocks.createInput(), totalCents: 15000 })).resolves.toBeNull();
    expect(mocks.inboxRepository.createInboxItem).not.toHaveBeenCalled();
    expect(mocks.inboxRepository.deleteInboxItem).not.toHaveBeenCalled();
  });

  it('SHOULD ignore the discarded amount once an OPEN item exists', async () => {
    mocks.inboxRepository.findReinvestmentForSync.mockResolvedValue({
      items: [openItem(30000), discardedItem(40000)],
      settings: mocks.settingsOn,
    });

    await setup.execute({ ...mocks.createInput(), totalCents: 28000 });

    expect(mocks.inboxRepository.updateInboxItem).toHaveBeenCalledWith(
      'open-1',
      expect.objectContaining({ amount: 30000 }),
    );
  });
});
