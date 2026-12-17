import { Test } from '@nestjs/testing';

import { InboxRateLimit } from '@finance/application/service/InboxRateLimit';
import AccountEntity from '@finance/domain/entity/AccountEntity';
import CreditCardEntity from '@finance/domain/entity/CreditCardEntity';
import FinanceInboxItemEntityFixture from '@finance/domain/entity/mocks/FinanceInboxItemEntity.fixture';
import { AccountStatus } from '@finance/domain/enum';
import { OwnerType } from '@shared/domain/entity/owner/OwnerEntity';

import { CreateExternalInboxItemUseCase } from './index';

// region Mocks

const now = new Date('2026-12-17T12:00:00.000Z');
const userId = 'user-1';
const tokenId = 'token-1';
const createdItem = new FinanceInboxItemEntityFixture().build();
const accessibleOwners = [
  { owner: OwnerType.USER, ownerId: userId },
  { owner: OwnerType.FAMILY, ownerId: 'family-1' },
  { archived: true, owner: OwnerType.FAMILY, ownerId: 'family-archived' },
];
const cardId = 'card-1';
const accountId = 'account-1';
const cards = [
  { id: cardId, status: AccountStatus.ACTIVE, title: 'Cartão Azul' },
  { id: 'card-2', status: AccountStatus.ACTIVE, title: 'Cartão Verde' },
  { id: 'card-3', status: AccountStatus.ARCHIVED, title: 'Cartão Antigo' },
] as unknown as CreditCardEntity[];
const accounts = [
  { id: accountId, name: 'Conta Corrente', status: AccountStatus.ACTIVE },
  { id: 'account-2', name: 'Conta Antiga', status: AccountStatus.ARCHIVED },
] as unknown as AccountEntity[];
const baseInput = {
  accessibleOwners,
  amount: 'R$ 12,34',
  date: '2026-12-16',
  description: 'Padaria',
  locale: 'pt-BR' as const,
  now,
  owner: OwnerType.USER,
  ownerId: userId,
  source: 'Cartão Azul',
  today: '2026-12-17',
  tokenId,
  userId,
};
const inboxRepositoryMock = {
  countOpenInboxItems: jest.fn().mockResolvedValue(0),
  createInboxItem: jest.fn().mockResolvedValue(createdItem),
  findRecentApiItem: jest.fn().mockResolvedValue(undefined),
};
const creditCardRepositoryMock = {
  findCreditCards: jest.fn().mockResolvedValue(cards),
};
const accountRepositoryMock = {
  findAccounts: jest.fn().mockResolvedValue(accounts),
};

// endregion Mocks

let setup: CreateExternalInboxItemUseCase;

beforeEach(async () => {
  jest.clearAllMocks();
  inboxRepositoryMock.countOpenInboxItems.mockResolvedValue(0);
  inboxRepositoryMock.createInboxItem.mockResolvedValue(createdItem);
  inboxRepositoryMock.findRecentApiItem.mockResolvedValue(undefined);
  creditCardRepositoryMock.findCreditCards.mockResolvedValue(cards);
  accountRepositoryMock.findAccounts.mockResolvedValue(accounts);

  const module = await Test.createTestingModule({
    providers: [
      CreateExternalInboxItemUseCase,
      { provide: 'IFinanceInboxRepository', useValue: inboxRepositoryMock },
      { provide: 'IFinanceCreditCardRepository', useValue: creditCardRepositoryMock },
      { provide: 'IFinanceAccountRepository', useValue: accountRepositoryMock },
      InboxRateLimit,
    ],
  }).compile();

  setup = module.get(CreateExternalInboxItemUseCase);
});

const mocks = {
  accountId,
  accountRepository: accountRepositoryMock,
  accounts,
  baseInput,
  cardId,
  cards,
  createdItem,
  creditCardRepository: creditCardRepositoryMock,
  inboxRepository: inboxRepositoryMock,
  now,
  tokenId,
  userId,
};
const spies = {};

export { mocks, setup, spies };
