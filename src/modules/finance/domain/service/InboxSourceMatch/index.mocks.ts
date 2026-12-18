import { InboxSourceCandidate, matchSource, normalizeInboxText } from './index';

// region Mocks

const candidatesMock: InboxSourceCandidate[] = [
  { id: 'card-1', name: 'Cartão Azul' },
  { id: 'card-2', name: 'Cartão Azul Empresarial' },
  { id: 'account-1', name: 'Conta Corrente' },
];

// endregion Mocks

// region Spies

// endregion Spies

const mocks = { candidates: candidatesMock };
const spies = {};
const setup = { matchSource, normalizeInboxText };

export { mocks, setup, spies };
