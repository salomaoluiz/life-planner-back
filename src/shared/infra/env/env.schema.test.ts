import { mocks, setup, throwableSetup } from './env.schema.mocks';

describe('validateEnvironment', () => {
  it('SHOULD return validated environment variables WHEN config is valid', () => {
    const result = setup(mocks.validConfig);

    expect(result).toEqual({
      ...mocks.validConfig,
      ACTIVITY_RETENTION_DAYS: 183,
      ACTIVITY_RETENTION_JOB_ENABLED: true,
      APP_ENVIRONMENT: 'development',
      B3_EVENTS_ENABLED: true,
      BRAPI_JOB_SHARE_PERCENT: 85,
      BRAPI_MONTHLY_LIMIT: 1000,
      CORS_ORIGINS: '',
      DB_POOL_CONNECTION_TIMEOUT_MS: 0,
      DB_POOL_IDLE_TIMEOUT_MS: 30000,
      DB_POOL_MAX: 20,
      DB_STATEMENT_TIMEOUT_MS: 0,
      EMBEDDINGS_DIMENSIONS: 1024,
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
      FILE_URL_TTL_SECONDS: 300,
      FINANCE_FINANCING_JOB_ENABLED: true,
      FINANCE_GOAL_GATE_TTL_MS: 60000,
      FINANCE_GOAL_JOB_ENABLED: true,
      FINANCE_INBOX_CLEANUP_JOB_ENABLED: true,
      FINANCE_MATERIALIZATION_GATE_TTL_MS: 60000,
      GOOGLE_AI_API_URL: 'https://generativelanguage.googleapis.com/v1beta',
      GOOGLE_AI_SEARCH_MODEL: 'gemini-2.5-flash',
      INVESTMENT_INCOME_SERIES_JOB_ENABLED: true,
      INVESTMENT_QUOTE_REFRESH_COOLDOWN_MS: 60000,
      INVESTMENT_QUOTES_BRAPI_BATCH_SIZE: 20,
      INVESTMENT_QUOTES_JOB_ENABLED: true,
      INVESTMENT_QUOTES_MIN_INTERVAL_MS: 0,
      JWT_EXPIRES_IN: 7200, // Coerced
      LLM_DAILY_LIGHT_LIMIT: 50,
      LLM_DAILY_SEARCH_LIMIT: 10,
      LLM_TIMEOUT_LIGHT_MS: 6000,
      LLM_TIMEOUT_SEARCH_MS: 15000,
      LLM_USAGE_TIMEZONE: 'America/Sao_Paulo',
      MARKET_DATA_CIRCUIT_MINUTES: 60,
      MARKET_INDEX_JOB_ENABLED: true,
      NASDAQ_ENABLED: true,
      NOTIFICATION_JOB_ENABLED: true,
      NOTIFICATION_TICK_MINUTES: 15,
      OPEN_FOOD_FACTS_TIMEOUT_MS: 2000,
      OPEN_FOOD_FACTS_URL: 'https://world.openfoodfacts.org',
      OPEN_FOOD_FACTS_USER_AGENT: 'LifePlanner/1.0',
      PERF_COUNT_QUERIES: false,
      PORT: 4000, // Coerced
      PTAX_ENABLED: true,
      SENTRY_ENABLED: false,
      SENTRY_TRACES_SAMPLE_RATE: 0,
      SESSION_IDLE_TTL_SECONDS: 172800,
      STOCK_FORECAST_GATE_TTL_MS: 60000,
      SWAGGER_ENABLED: true,
      TRAVEL_CALENDAR_FEED_MAX_EVENTS: 1000,
      TRAVEL_CALENDAR_FEED_RATE_PER_HOUR: 60,
      TRAVEL_CALENDAR_GOOGLE_SUBSCRIBE_ENABLED: false,
      TRIP_BOOKING_MAX_ATTACHMENTS: 10,
      VERSION_CHECK_TTL_SECONDS: 600,
      WEATHER_CIRCUIT_MINUTES: 15,
      WEATHER_DAILY_CALL_LIMIT: 2000,
      WEATHER_ENABLED: true,
      WEATHER_PROVIDER: 'open-meteo',
      YAHOO_ENABLED: true,
    });
  });

  it('SHOULD require NOTIFICATION_ACK_SECRET only while the notification job is enabled (spec 131)', () => {
    const withoutSecret = { ...mocks.validConfig, NOTIFICATION_ACK_SECRET: undefined };

    expect(throwableSetup(withoutSecret)).toBeInstanceOf(Error);
    expect(throwableSetup({ ...withoutSecret, NOTIFICATION_ACK_SECRET: 'short' })).toBeInstanceOf(
      Error,
    );
    expect(
      setup({ ...withoutSecret, NOTIFICATION_JOB_ENABLED: 'false' }).NOTIFICATION_ACK_SECRET,
    ).toBeUndefined();
    expect(
      setup({ ...withoutSecret, NOTIFICATION_ACK_SECRET: '', NOTIFICATION_JOB_ENABLED: 'false' })
        .NOTIFICATION_ACK_SECRET,
    ).toBeUndefined();
  });

  it('SHOULD validate the investment quote variables (spec 104)', () => {
    const result = setup({
      ...mocks.validConfig,
      BRAPI_TOKEN: '',
      FINNHUB_TOKEN: 'your-finnhub-token',
      INVESTMENT_QUOTES_BRAPI_BATCH_SIZE: '10',
      INVESTMENT_QUOTES_JOB_ENABLED: 'false',
      INVESTMENT_QUOTES_MIN_INTERVAL_MS: '14400000',
      MARKET_INDEX_JOB_ENABLED: 'false',
    });

    expect(result).toMatchObject({
      BRAPI_TOKEN: undefined,
      FINNHUB_TOKEN: 'your-finnhub-token',
      INVESTMENT_QUOTES_BRAPI_BATCH_SIZE: 10,
      INVESTMENT_QUOTES_JOB_ENABLED: false,
      INVESTMENT_QUOTES_MIN_INTERVAL_MS: 14400000,
      MARKET_INDEX_JOB_ENABLED: false,
    });
  });

  it('SHOULD validate the version variables (spec 056)', () => {
    const result = setup({
      ...mocks.validConfig,
      APP_ENVIRONMENT: 'staging',
      GITHUB_TOKEN: '',
      VERSION_CHECK_TTL_SECONDS: '30',
      VERSION_REPO_API: 'your-org/your-api',
    });

    expect(result).toMatchObject({
      APP_ENVIRONMENT: 'staging',
      GITHUB_TOKEN: undefined,
      VERSION_CHECK_TTL_SECONDS: 30,
      VERSION_REPO_API: 'your-org/your-api',
    });
    expect(result.VERSION_REPO_APP).toBeUndefined();
    expect(throwableSetup({ ...mocks.validConfig, APP_ENVIRONMENT: 'qa' })).toBeInstanceOf(Error);
    expect(throwableSetup({ ...mocks.validConfig, VERSION_CHECK_TTL_SECONDS: '0' })).toBeInstanceOf(
      Error,
    );
  });

  it('SHOULD use default values WHEN optional fields are missing', () => {
    const result = setup(mocks.partialConfig);

    expect(result).toMatchObject({
      CORS_ORIGINS: '',
      JWT_EXPIRES_IN: 3600,
      NODE_ENV: 'development',
      PORT: 3000,
      SESSION_IDLE_TTL_SECONDS: 172800,
    });
  });

  it('SHOULD coerce the stock forecast gate TTL AND reject negative values (spec 123)', () => {
    expect(
      setup({ ...mocks.validConfig, STOCK_FORECAST_GATE_TTL_MS: '0' }).STOCK_FORECAST_GATE_TTL_MS,
    ).toBe(0);
    expect(
      setup({ ...mocks.validConfig, STOCK_FORECAST_GATE_TTL_MS: '' }).STOCK_FORECAST_GATE_TTL_MS,
    ).toBe(60000);
    expect(
      throwableSetup({ ...mocks.validConfig, STOCK_FORECAST_GATE_TTL_MS: '-1' }),
    ).toBeInstanceOf(Error);
  });

  it('SHOULD coerce the materialization gate TTL AND reject negative values (spec 081)', () => {
    expect(
      setup({ ...mocks.validConfig, FINANCE_MATERIALIZATION_GATE_TTL_MS: '0' })
        .FINANCE_MATERIALIZATION_GATE_TTL_MS,
    ).toBe(0);
    expect(
      setup({ ...mocks.validConfig, FINANCE_MATERIALIZATION_GATE_TTL_MS: '' })
        .FINANCE_MATERIALIZATION_GATE_TTL_MS,
    ).toBe(60000);
    expect(
      throwableSetup({ ...mocks.validConfig, FINANCE_MATERIALIZATION_GATE_TTL_MS: '-1' }),
    ).toBeInstanceOf(Error);
  });

  it('SHOULD coerce the pool variables AND reject invalid values', () => {
    const result = setup({
      ...mocks.validConfig,
      DB_POOL_CONNECTION_TIMEOUT_MS: '5000',
      DB_POOL_IDLE_TIMEOUT_MS: '10000',
      DB_POOL_MAX: '25',
      DB_STATEMENT_TIMEOUT_MS: '15000',
    });

    expect(result).toMatchObject({
      DB_POOL_CONNECTION_TIMEOUT_MS: 5000,
      DB_POOL_IDLE_TIMEOUT_MS: 10000,
      DB_POOL_MAX: 25,
      DB_STATEMENT_TIMEOUT_MS: 15000,
    });
    expect(setup({ ...mocks.validConfig, DB_POOL_MAX: '' }).DB_POOL_MAX).toBe(20);
    expect(throwableSetup({ ...mocks.validConfig, DB_POOL_MAX: '0' })).toBeInstanceOf(Error);
    expect(throwableSetup({ ...mocks.validConfig, DB_POOL_MAX: '2.5' })).toBeInstanceOf(Error);
    expect(throwableSetup({ ...mocks.validConfig, DB_STATEMENT_TIMEOUT_MS: '-1' })).toBeInstanceOf(
      Error,
    );
  });

  it('SHOULD keep CORS_ORIGINS WHEN provided', () => {
    const result = setup({ ...mocks.validConfig, CORS_ORIGINS: 'http://localhost:8081' });

    expect(result.CORS_ORIGINS).toBe('http://localhost:8081');
  });

  it('SHOULD default SESSION_IDLE_TTL_SECONDS to 2 days AND coerce a provided value', () => {
    expect(setup(mocks.partialConfig).SESSION_IDLE_TTL_SECONDS).toBe(172800);
    expect(
      setup({ ...mocks.validConfig, SESSION_IDLE_TTL_SECONDS: '3600' }).SESSION_IDLE_TTL_SECONDS,
    ).toBe(3600);
  });

  it('SHOULD reject a non-positive SESSION_IDLE_TTL_SECONDS', () => {
    expect(throwableSetup({ ...mocks.validConfig, SESSION_IDLE_TTL_SECONDS: '0' })).toBeInstanceOf(
      Error,
    );
  });

  it.each([
    { expected: false, raw: 'false' },
    { expected: true, raw: 'true' },
    { expected: true, raw: undefined },
  ])('SHOULD parse SWAGGER_ENABLED=$raw as $expected', ({ expected, raw }) => {
    const result = setup({ ...mocks.partialConfig, SWAGGER_ENABLED: raw });

    expect(result.SWAGGER_ENABLED).toBe(expected);
  });

  it.each(['banana', '0', '1', 'FALSE', ''])('SHOULD reject SWAGGER_ENABLED=%j', (raw) => {
    expect(throwableSetup({ ...mocks.partialConfig, SWAGGER_ENABLED: raw })).toBeInstanceOf(Error);
  });

  it('SHOULD throw Error WHEN config is invalid', () => {
    const result = throwableSetup(mocks.invalidConfig);

    expect(result).toBeInstanceOf(Error);
  });

  it('SHOULD include validation details in error message WHEN config fails validation', () => {
    const result = throwableSetup(mocks.invalidConfig) as Error;

    const json = {
      errors: [],
      properties: {
        DB_HOST: { errors: ['Invalid input: expected string, received undefined'] },
        DB_NAME: { errors: ['Invalid input: expected string, received undefined'] },
        DB_PASSWORD: { errors: ['Invalid input: expected string, received undefined'] },
        DB_PORT: { errors: ['Invalid input: expected string, received undefined'] },
        DB_USER: { errors: ['Invalid input: expected string, received undefined'] },
        JWT_SECRET: { errors: ['Invalid input: expected string, received undefined'] },
        NODE_ENV: {
          errors: ['Invalid option: expected one of \\"development\\"|\\"production\\"|\\"test\\"'],
        },
        PORT: { errors: ['Invalid input: expected number, received NaN'] },
      },
    };

    const keys = Object.keys(json.properties);
    keys.forEach((key) => {
      expect(result.message).toContain(
        json.properties[key as keyof typeof json.properties].errors[0],
      );
    });
  });

  it.each([
    { expected: true, raw: '1' },
    { expected: false, raw: '0' },
    { expected: false, raw: '' },
    { expected: false, raw: undefined },
  ])('SHOULD parse PERF_COUNT_QUERIES=$raw as $expected', ({ expected, raw }) => {
    const result = setup({ ...mocks.validConfig, PERF_COUNT_QUERIES: raw });

    expect(result.PERF_COUNT_QUERIES).toBe(expected);
  });

  it('SHOULD reject PERF_COUNT_QUERIES=banana', () => {
    expect(throwableSetup({ ...mocks.validConfig, PERF_COUNT_QUERIES: 'banana' })).toBeInstanceOf(
      Error,
    );
  });
});

describe('GIVEN the monitoring variables (spec 106)', () => {
  it('SHOULD default to disabled with no traces AND treat empty strings as unset', () => {
    const result = setup({
      ...mocks.validConfig,
      SENTRY_DSN: '',
      SENTRY_ENABLED: '',
      SENTRY_TRACES_SAMPLE_RATE: '',
    });

    expect(result).toMatchObject({
      SENTRY_DSN: undefined,
      SENTRY_ENABLED: false,
      SENTRY_TRACES_SAMPLE_RATE: 0,
    });
  });

  it('SHOULD accept a DSN, enabled and a rate between 0 and 1', () => {
    const result = setup({
      ...mocks.validConfig,
      SENTRY_DSN: 'https://public@example.com/1',
      SENTRY_ENABLED: 'true',
      SENTRY_TRACES_SAMPLE_RATE: '0.1',
    });

    expect(result).toMatchObject({ SENTRY_ENABLED: true, SENTRY_TRACES_SAMPLE_RATE: 0.1 });
  });

  it('SHOULD reject a sample rate above 1', () => {
    expect(throwableSetup({ ...mocks.validConfig, SENTRY_TRACES_SAMPLE_RATE: '2' })).toBeInstanceOf(
      Error,
    );
  });
});

describe('GIVEN the notification variables (spec 124)', () => {
  it('SHOULD accept only tick intervals that land on the same minutes every hour', () => {
    expect(setup({ ...mocks.validConfig, NOTIFICATION_TICK_MINUTES: '30' })).toEqual(
      expect.objectContaining({ NOTIFICATION_TICK_MINUTES: 30 }),
    );
    expect(() => setup({ ...mocks.validConfig, NOTIFICATION_TICK_MINUTES: '7' })).toThrow();
  });

  it('SHOULD turn the job off only with false AND treat empty VAPID keys as unset', () => {
    const result = setup({
      ...mocks.validConfig,
      NOTIFICATION_JOB_ENABLED: 'false',
      VAPID_PUBLIC_KEY: '',
    });

    expect(result.NOTIFICATION_JOB_ENABLED).toBe(false);
    expect(result.VAPID_PUBLIC_KEY).toBeUndefined();
  });
});

describe('GIVEN the finance inbox cleanup variable (spec 165)', () => {
  it('SHOULD default the job to enabled AND turn it off only with false', () => {
    expect(setup(mocks.validConfig).FINANCE_INBOX_CLEANUP_JOB_ENABLED).toBe(true);
    expect(
      setup({ ...mocks.validConfig, FINANCE_INBOX_CLEANUP_JOB_ENABLED: 'false' })
        .FINANCE_INBOX_CLEANUP_JOB_ENABLED,
    ).toBe(false);
    expect(
      setup({ ...mocks.validConfig, FINANCE_INBOX_CLEANUP_JOB_ENABLED: '' })
        .FINANCE_INBOX_CLEANUP_JOB_ENABLED,
    ).toBe(true);
  });
});

describe('GIVEN the activity history variables (spec 127)', () => {
  it('SHOULD default the retention to 183 days AND the job to enabled', () => {
    const result = setup(mocks.validConfig);

    expect(result.ACTIVITY_RETENTION_DAYS).toBe(183);
    expect(result.ACTIVITY_RETENTION_JOB_ENABLED).toBe(true);
  });

  it('SHOULD read the retention days AND turn the job off only with false', () => {
    const result = setup({
      ...mocks.validConfig,
      ACTIVITY_RETENTION_DAYS: '90',
      ACTIVITY_RETENTION_JOB_ENABLED: 'false',
    });

    expect(result.ACTIVITY_RETENTION_DAYS).toBe(90);
    expect(result.ACTIVITY_RETENTION_JOB_ENABLED).toBe(false);
    expect(() => setup({ ...mocks.validConfig, ACTIVITY_RETENTION_DAYS: '0' })).toThrow();
  });

  it('SHOULD fail WHEN FILE_URL_SECRET is missing or short (spec 152)', () => {
    const withoutSecret: Record<string, unknown> = { ...mocks.partialConfig };

    delete withoutSecret.FILE_URL_SECRET;

    expect(throwableSetup(withoutSecret)).toBeInstanceOf(Error);
    expect(throwableSetup({ ...mocks.partialConfig, FILE_URL_SECRET: 'too-short' })).toBeInstanceOf(
      Error,
    );
  });

  it('SHOULD require TRAVEL_CALENDAR_FEED_SECRET and default the Google flag off (spec 153)', () => {
    const withoutSecret: Record<string, unknown> = { ...mocks.partialConfig };

    delete withoutSecret.TRAVEL_CALENDAR_FEED_SECRET;

    expect(throwableSetup(withoutSecret)).toBeInstanceOf(Error);
    expect(
      throwableSetup({ ...mocks.partialConfig, TRAVEL_CALENDAR_FEED_SECRET: 'too-short' }),
    ).toBeInstanceOf(Error);

    const result = setup(mocks.partialConfig);

    expect(result.TRAVEL_CALENDAR_GOOGLE_SUBSCRIBE_ENABLED).toBe(false);
    expect(result.TRAVEL_CALENDAR_FEED_RATE_PER_HOUR).toBe(60);
    expect(result.TRAVEL_CALENDAR_FEED_MAX_EVENTS).toBe(1000);
    expect(
      setup({ ...mocks.partialConfig, TRAVEL_CALENDAR_GOOGLE_SUBSCRIBE_ENABLED: 'true' })
        .TRAVEL_CALENDAR_GOOGLE_SUBSCRIBE_ENABLED,
    ).toBe(true);
  });

  it('SHOULD fail WHEN FILE_STORAGE_DRIVER is not local (spec 152)', () => {
    expect(throwableSetup({ ...mocks.partialConfig, FILE_STORAGE_DRIVER: 's3' })).toBeInstanceOf(
      Error,
    );
  });
});
