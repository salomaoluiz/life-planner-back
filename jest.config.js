/* eslint-disable no-undef */
// Heavy steps run one at a time on the machine (scripts/hooks/run-heavy.mjs), so Jest stays small too.
const requestedWorkers = Number.parseInt(process.env.JEST_MAX_WORKERS ?? '', 10);
const maxWorkers = requestedWorkers > 0 ? requestedWorkers : 2;

module.exports = {
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!**/*.fixture.ts',
    '!**/*.fixtures.ts',
    '!**/*.mock.ts',
    '!**/*.mocks.ts',
    '!**/*.module.ts',
    '!src/main.ts',
    '!src/instrument.ts',
  ],
  coverageDirectory: './coverage',
  coverageThreshold: {
    global: {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
  },
  maxWorkers,
  moduleDirectories: ['node_modules', 'src'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@activity/(.*)$': '<rootDir>/src/modules/activity/$1',
    '^@api/(.*)$': '<rootDir>/src/api/$1',
    '^@api-token/(.*)$': '<rootDir>/src/modules/api-token/$1',
    '^@family/(.*)$': '<rootDir>/src/modules/family/$1',
    '^@investment/(.*)$': '<rootDir>/src/modules/investment/$1',
    '^@finance/(.*)$': '<rootDir>/src/modules/finance/$1',
    '^@notification/(.*)$': '<rootDir>/src/modules/notification/$1',
    '^@shared/(.*)$': '<rootDir>/src/shared/$1',
    '^@stock/(.*)$': '<rootDir>/src/modules/stock/$1',
    '^@routine/(.*)$': '<rootDir>/src/modules/routine/$1',
    '^@travel/(.*)$': '<rootDir>/src/modules/travel/$1',
    '^@user/(.*)$': '<rootDir>/src/modules/user/$1',
    '^@version/(.*)$': '<rootDir>/src/modules/version/$1',
    '^@db/(.*)$': '<rootDir>/generated/prisma/$1',
  },
  preset: 'ts-jest',
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],
  testEnvironment: 'node',
  testPathIgnorePatterns: [
    '/node_modules/',
    '/tests/',
    '\\.perf\\.test\\.ts$',
    '/\\.claude/worktrees/',
  ],
  testRegex: '.*\\.test\\.ts$',
  workerIdleMemoryLimit: '1GB',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  transformIgnorePatterns: ['jest-runner'],
};
