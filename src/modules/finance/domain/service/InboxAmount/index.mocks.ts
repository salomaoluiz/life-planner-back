import { INBOX_AMOUNT_MAX_CENTS, parseLooseAmount } from './index';

// region Mocks

const maxCentsMock = INBOX_AMOUNT_MAX_CENTS;

// endregion Mocks

// region Spies

// endregion Spies

const mocks = { maxCents: maxCentsMock };
const spies = {};
const setup = { parseLooseAmount };

export { mocks, setup, spies };
