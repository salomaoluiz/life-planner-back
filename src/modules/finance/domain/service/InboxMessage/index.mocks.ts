import { formatInboxMessage } from './index';

// region Mocks

const descriptionMock = 'Bakery';
const centsMock = 1234;

// endregion Mocks

// region Spies

// endregion Spies

const mocks = { cents: centsMock, description: descriptionMock };
const spies = {};
const setup = { formatInboxMessage };

export { mocks, setup, spies };
