import { mocks, setup, spies } from './env.service.mocks';

type EnvService = Awaited<EnvServicePromise>;
type EnvServiceKey = keyof EnvService;
type EnvServicePromise = ReturnType<typeof setup>;
type EnvVarKey = keyof typeof mocks.envVars;

const testCases: { key: EnvVarKey; method: EnvServiceKey }[] = [
  { key: 'NODE_ENV', method: 'environment' },
  { key: 'APP_ENVIRONMENT', method: 'appEnvironment' },
  { key: 'BRAPI_TOKEN', method: 'brapiToken' },
  { key: 'EMBEDDINGS_API_KEY', method: 'embeddingsApiKey' },
  { key: 'EMBEDDINGS_API_URL', method: 'embeddingsApiUrl' },
  { key: 'EMBEDDINGS_DIMENSIONS', method: 'embeddingsDimensions' },
  { key: 'EMBEDDINGS_MODEL', method: 'embeddingsModel' },
  { key: 'FINNHUB_TOKEN', method: 'finnhubToken' },
  { key: 'GOOGLE_AI_API_KEY', method: 'googleAiApiKey' },
  { key: 'GOOGLE_AI_API_URL', method: 'googleAiApiUrl' },
  { key: 'GOOGLE_AI_SEARCH_MODEL', method: 'googleAiSearchModel' },
  { key: 'LLM_API_KEY', method: 'llmApiKey' },
  { key: 'LLM_API_URL', method: 'llmApiUrl' },
  { key: 'LLM_DAILY_LIGHT_LIMIT', method: 'llmDailyLightLimit' },
  { key: 'LLM_DAILY_SEARCH_LIMIT', method: 'llmDailySearchLimit' },
  { key: 'LLM_MODEL_LIGHT', method: 'llmModelLight' },
  { key: 'LLM_MODEL_SEARCH', method: 'llmModelSearch' },
  { key: 'LLM_TIMEOUT_LIGHT_MS', method: 'llmTimeoutLightMs' },
  { key: 'LLM_TIMEOUT_SEARCH_MS', method: 'llmTimeoutSearchMs' },
  { key: 'LLM_USAGE_TIMEZONE', method: 'llmUsageTimezone' },
  { key: 'OPEN_FOOD_FACTS_TIMEOUT_MS', method: 'openFoodFactsTimeoutMs' },
  { key: 'OPEN_FOOD_FACTS_URL', method: 'openFoodFactsUrl' },
  { key: 'OPEN_FOOD_FACTS_USER_AGENT', method: 'openFoodFactsUserAgent' },
  { key: 'INVESTMENT_QUOTES_BRAPI_BATCH_SIZE', method: 'investmentQuotesBrapiBatchSize' },
  { key: 'INVESTMENT_QUOTES_JOB_ENABLED', method: 'investmentQuotesJobEnabled' },
  { key: 'INVESTMENT_INCOME_SERIES_JOB_ENABLED', method: 'investmentIncomeSeriesJobEnabled' },
  { key: 'MARKET_INDEX_JOB_ENABLED', method: 'marketIndexJobEnabled' },
  { key: 'EXPO_ACCESS_TOKEN', method: 'expoAccessToken' },
  { key: 'ACTIVITY_RETENTION_DAYS', method: 'activityRetentionDays' },
  { key: 'B3_EVENTS_ENABLED', method: 'b3EventsEnabled' },
  { key: 'BRAPI_JOB_SHARE_PERCENT', method: 'brapiJobSharePercent' },
  { key: 'BRAPI_MONTHLY_LIMIT', method: 'brapiMonthlyLimit' },
  { key: 'MARKET_DATA_CIRCUIT_MINUTES', method: 'marketDataCircuitMinutes' },
  { key: 'NASDAQ_ENABLED', method: 'nasdaqEnabled' },
  { key: 'PTAX_ENABLED', method: 'ptaxEnabled' },
  { key: 'YAHOO_ENABLED', method: 'yahooEnabled' },
  { key: 'ACTIVITY_RETENTION_JOB_ENABLED', method: 'activityRetentionJobEnabled' },
  { key: 'NOTIFICATION_ACK_SECRET', method: 'notificationAckSecret' },
  { key: 'NOTIFICATION_JOB_ENABLED', method: 'notificationJobEnabled' },
  { key: 'NOTIFICATION_TICK_MINUTES', method: 'notificationTickMinutes' },
  { key: 'VAPID_PRIVATE_KEY', method: 'vapidPrivateKey' },
  { key: 'VAPID_PUBLIC_KEY', method: 'vapidPublicKey' },
  { key: 'VAPID_SUBJECT', method: 'vapidSubject' },
  { key: 'INVESTMENT_QUOTES_MIN_INTERVAL_MS', method: 'investmentQuotesMinIntervalMs' },
  { key: 'INVESTMENT_QUOTE_REFRESH_COOLDOWN_MS', method: 'investmentQuoteRefreshCooldownMs' },
  { key: 'GITHUB_TOKEN', method: 'githubToken' },
  { key: 'VERSION_CHECK_TTL_SECONDS', method: 'versionCheckTtlSeconds' },
  { key: 'VERSION_REPO_API', method: 'versionRepoApi' },
  { key: 'VERSION_REPO_APP', method: 'versionRepoApp' },
  { key: 'PERF_COUNT_QUERIES', method: 'perfCountQueries' },
  { key: 'PORT', method: 'port' },
  { key: 'CORS_ORIGINS', method: 'corsOrigins' },
  { key: 'DB_HOST', method: 'dbHost' },
  { key: 'DB_NAME', method: 'dbName' },
  { key: 'DB_PASSWORD', method: 'dbPassword' },
  { key: 'DB_POOL_CONNECTION_TIMEOUT_MS', method: 'dbPoolConnectionTimeoutMs' },
  { key: 'DB_POOL_IDLE_TIMEOUT_MS', method: 'dbPoolIdleTimeoutMs' },
  { key: 'DB_POOL_MAX', method: 'dbPoolMax' },
  { key: 'DB_PORT', method: 'dbPort' },
  { key: 'DB_STATEMENT_TIMEOUT_MS', method: 'dbStatementTimeoutMs' },
  { key: 'DB_USER', method: 'dbUser' },
  { key: 'FINANCE_MATERIALIZATION_GATE_TTL_MS', method: 'financeMaterializationGateTtlMs' },
  { key: 'JWT_EXPIRES_IN', method: 'jwtExpiresIn' },
  { key: 'STOCK_FORECAST_GATE_TTL_MS', method: 'stockForecastGateTtlMs' },
  { key: 'JWT_SECRET', method: 'jwtSecret' },
  { key: 'SENTRY_DSN', method: 'sentryDsn' },
  { key: 'SENTRY_ENABLED', method: 'sentryEnabled' },
  { key: 'SENTRY_ENVIRONMENT', method: 'sentryEnvironment' },
  { key: 'SENTRY_TRACES_SAMPLE_RATE', method: 'sentryTracesSampleRate' },
  { key: 'SESSION_IDLE_TTL_SECONDS', method: 'sessionIdleTtlSeconds' },
  { key: 'SWAGGER_ENABLED', method: 'swaggerEnabled' },
];

test.each(testCases)(
  'SHOULD return the correct value for $method mapped to env $key',
  async ({ key, method }) => {
    const service = await setup();

    const result = service[method];

    expect(spies.nestConfigServiceGet).toHaveBeenCalledTimes(1);
    expect(spies.nestConfigServiceGet).toHaveBeenCalledWith(key);
    expect(result).toBe(mocks.envVars[key]);
  },
);
