import { expiryFor, generateTokenValue, hashTokenValue, prefixOf, stateOf } from './index';

// region Mocks

// SHA-256("abc"), a published test vector.
const abcHashMock = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const tokenRegexMock = /^lpt_[A-Za-z0-9_-]{43}$/;
const nowMock = new Date('2026-12-17T12:00:00.000Z');

// endregion Mocks

// region Spies

// endregion Spies

const mocks = { abcHash: abcHashMock, now: nowMock, tokenRegex: tokenRegexMock };
const spies = {};
const setup = { expiryFor, generateTokenValue, hashTokenValue, prefixOf, stateOf };

export { mocks, setup, spies };
