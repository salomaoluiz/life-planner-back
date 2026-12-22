import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import { EnvService } from './env.service';

// region Mocks

const envVarsMock = {
  ACTIVITY_RETENTION_DAYS: 183,
  ACTIVITY_RETENTION_JOB_ENABLED: true,
  APP_ENVIRONMENT: 'staging',
  B3_EVENTS_ENABLED: true,
  BRAPI_JOB_SHARE_PERCENT: 85,
  BRAPI_MONTHLY_LIMIT: 1000,
  BRAPI_TOKEN: 'your-brapi-token',
  CORS_ORIGINS: 'http://localhost:8081',
  DB_HOST: 'localhost',
  DB_NAME: 'test_db',
  DB_PASSWORD: 'password',
  DB_POOL_CONNECTION_TIMEOUT_MS: 5000,
  DB_POOL_IDLE_TIMEOUT_MS: 30000,
  DB_POOL_MAX: 20,
  DB_PORT: 5432,
  DB_STATEMENT_TIMEOUT_MS: 10000,
  DB_USER: 'user',
  EMBEDDINGS_API_KEY: 'your-embeddings-key',
  EMBEDDINGS_API_URL: 'https://embeddings.example.com/v1',
  EMBEDDINGS_DIMENSIONS: 1024,
  EMBEDDINGS_MODEL: 'your-embeddings-model',
  EXPO_ACCESS_TOKEN: 'your-expo-token',
  FILE_IMAGE_MAX_SIDE: 2400,
  FILE_MAX_BYTES: 15728640,
  FILE_OWNER_QUOTA_BYTES: 1073741824,
  FILE_QUOTA_WARN_PERCENT: 80,
  FILE_STORAGE_DRIVER: 'local',
  FILE_STORAGE_PATH: '/data/files',
  FILE_SWEEP_GRACE_MINUTES: 60,
  FILE_SWEEP_JOB_ENABLED: true,
  FILE_THUMB_SIDE: 320,
  FILE_THUMB_URL_TTL_SECONDS: 3600,
  FILE_URL_SECRET: 'your-file-url-secret-0123456789-abcdef',
  FILE_URL_TTL_SECONDS: 300,
  FINANCE_FINANCING_JOB_ENABLED: true,
  FINANCE_GOAL_GATE_TTL_MS: 60000,
  FINANCE_GOAL_JOB_ENABLED: true,
  FINANCE_INBOX_CLEANUP_JOB_ENABLED: true,
  FINANCE_MATERIALIZATION_GATE_TTL_MS: 60000,
  FINNHUB_TOKEN: 'your-finnhub-token',
  GITHUB_TOKEN: 'your-token',
  GOOGLE_AI_API_KEY: 'your-google-ai-key',
  GOOGLE_AI_API_URL: 'https://google.example.com/v1beta',
  GOOGLE_AI_SEARCH_MODEL: 'your-google-model',
  INVESTMENT_INCOME_SERIES_JOB_ENABLED: true,
  INVESTMENT_QUOTE_REFRESH_COOLDOWN_MS: 60000,
  INVESTMENT_QUOTES_BRAPI_BATCH_SIZE: 20,
  INVESTMENT_QUOTES_JOB_ENABLED: true,
  INVESTMENT_QUOTES_MIN_INTERVAL_MS: 0,
  JWT_EXPIRES_IN: '1d',
  JWT_SECRET: 'secret',
  LLM_API_KEY: 'your-llm-key',
  LLM_API_URL: 'https://llm.example.com/v1',
  LLM_DAILY_LIGHT_LIMIT: 50,
  LLM_DAILY_SEARCH_LIMIT: 10,
  LLM_MODEL_LIGHT: 'your-light-model',
  LLM_MODEL_SEARCH: 'your-search-model',
  LLM_TIMEOUT_LIGHT_MS: 6000,
  LLM_TIMEOUT_SEARCH_MS: 15000,
  LLM_USAGE_TIMEZONE: 'America/Sao_Paulo',
  MARKET_DATA_CIRCUIT_MINUTES: 60,
  MARKET_INDEX_JOB_ENABLED: true,
  NASDAQ_ENABLED: true,
  NODE_ENV: 'test',
  NOTIFICATION_ACK_SECRET: 'your-ack-secret-0123456789',
  NOTIFICATION_JOB_ENABLED: true,
  NOTIFICATION_TICK_MINUTES: 15,
  OPEN_FOOD_FACTS_TIMEOUT_MS: 2000,
  OPEN_FOOD_FACTS_URL: 'https://off.example.com',
  OPEN_FOOD_FACTS_USER_AGENT: 'LifePlanner/1.0',
  PERF_COUNT_QUERIES: false,
  PORT: 3000,
  PTAX_ENABLED: true,
  SENTRY_DSN: undefined,
  SENTRY_ENABLED: false,
  SENTRY_ENVIRONMENT: undefined,
  SENTRY_TRACES_SAMPLE_RATE: 0,
  SESSION_IDLE_TTL_SECONDS: 172800,
  STOCK_FORECAST_GATE_TTL_MS: 60000,
  SWAGGER_ENABLED: true,
  TRAVEL_CALENDAR_FEED_MAX_EVENTS: 1000,
  TRAVEL_CALENDAR_FEED_RATE_PER_HOUR: 60,
  TRAVEL_CALENDAR_FEED_SECRET: 'your-calendar-secret-0123456789-abcdef',
  TRAVEL_CALENDAR_GOOGLE_SUBSCRIBE_ENABLED: false,
  TRIP_BOOKING_MAX_ATTACHMENTS: 10,
  VAPID_PRIVATE_KEY: 'your-vapid-private-key',
  VAPID_PUBLIC_KEY: 'your-vapid-public-key',
  VAPID_SUBJECT: 'mailto:you@example.com',
  VERSION_CHECK_TTL_SECONDS: 600,
  VERSION_REPO_API: 'your-org/your-api',
  VERSION_REPO_APP: 'your-org/your-app',
  WEATHER_CIRCUIT_MINUTES: 15,
  WEATHER_DAILY_CALL_LIMIT: 2000,
  WEATHER_ENABLED: true,
  WEATHER_PROVIDER: 'open-meteo',
  YAHOO_ENABLED: true,
};

const nestConfigServiceMock = {
  get: jest.fn((key: keyof typeof envVarsMock) => envVarsMock[key]),
};

// endregion Mocks

// region Spies

const nestConfigServiceGetSpy = jest.mocked(nestConfigServiceMock.get);

// endregion Spies

beforeEach(() => {
  jest.clearAllMocks();
});

async function setup() {
  const module = await Test.createTestingModule({
    providers: [
      EnvService,
      {
        provide: ConfigService,
        useValue: nestConfigServiceMock,
      },
    ],
  }).compile();

  return module.get<EnvService>(EnvService);
}

const mocks = {
  envVars: envVarsMock,
  nestConfigService: nestConfigServiceMock,
};

const spies = {
  nestConfigServiceGet: nestConfigServiceGetSpy,
};

export { mocks, setup, spies };
