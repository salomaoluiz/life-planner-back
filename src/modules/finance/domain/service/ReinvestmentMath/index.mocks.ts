import {
  ceil50,
  firstDayOfMonth,
  lastDayOfMonth,
  reinvestmentAmount,
  reinvestmentDescription,
} from './index';

// region Mocks

const stepCentsMock = 5000;

// endregion Mocks

// region Spies

// endregion Spies

const mocks = { stepCents: stepCentsMock };
const spies = {};
const setup = {
  ceil50,
  firstDayOfMonth,
  lastDayOfMonth,
  reinvestmentAmount,
  reinvestmentDescription,
};

export { mocks, setup, spies };
