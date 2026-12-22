import { faker } from '@faker-js/faker';

import { EnvService } from './env.service';

class EnvServiceFixture {
  value = {} as Record<keyof EnvService, unknown>;

  constructor() {
    this.withDefault();
  }

  build() {
    const temp = { ...this.value };
    this.withDefault();
    return temp;
  }

  withDefault() {
    this.value = {
      activityRetentionDays: 183,
      activityRetentionJobEnabled: true,
      appEnvironment: 'development',
      b3EventsEnabled: true,
      brapiJobSharePercent: 85,
      brapiMonthlyLimit: 1000,
      brapiToken: undefined,
      corsOrigins: '',
      dbHost: faker.internet.ipv4(),
      dbName: faker.string.alphanumeric(10),
      dbPassword: faker.internet.password(),
      dbPoolConnectionTimeoutMs: 0,
      dbPoolIdleTimeoutMs: 30000,
      dbPoolMax: 20,
      dbPort: faker.internet.port().toString(),
      dbStatementTimeoutMs: 0,
      dbUser: faker.internet.username(),
      embeddingsApiKey: undefined,
      embeddingsApiUrl: undefined,
      embeddingsDimensions: 1024,
      embeddingsModel: undefined,
      environment: faker.helpers.arrayElement(['development', 'production', 'test']),
      expoAccessToken: undefined,
      fileImageMaxSide: 2400,
      fileMaxBytes: 15728640,
      fileOwnerQuotaBytes: 1073741824,
      fileQuotaWarnPercent: 80,
      fileStorageDriver: 'local',
      fileStoragePath: '/data/files',
      fileSweepGraceMinutes: 60,
      fileSweepJobEnabled: true,
      fileThumbSide: 320,
      fileThumbUrlTtlSeconds: 3600,
      fileUrlSecret: 'your-file-url-secret-0123456789-abcdef',
      fileUrlTtlSeconds: 300,
      financeFinancingJobEnabled: true,
      financeGoalGateTtlMs: 60000,
      financeGoalJobEnabled: true,
      financeInboxCleanupJobEnabled: true,
      financeMaterializationGateTtlMs: 60000,
      finnhubToken: undefined,
      githubToken: undefined,
      googleAiApiKey: undefined,
      googleAiApiUrl: 'https://generativelanguage.googleapis.com/v1beta',
      googleAiSearchModel: 'gemini-2.5-flash',
      investmentIncomeSeriesJobEnabled: true,
      investmentQuoteRefreshCooldownMs: 60000,
      investmentQuotesBrapiBatchSize: 20,
      investmentQuotesJobEnabled: true,
      investmentQuotesMinIntervalMs: 0,
      jwtExpiresIn: faker.number.int({ max: 86400, min: 3600 }),
      jwtSecret: faker.string.alphanumeric(64),
      llmApiKey: undefined,
      llmApiUrl: undefined,
      llmDailyLightLimit: 50,
      llmDailySearchLimit: 10,
      llmModelLight: undefined,
      llmModelSearch: undefined,
      llmTimeoutLightMs: 6000,
      llmTimeoutSearchMs: 15000,
      llmUsageTimezone: 'America/Sao_Paulo',
      marketDataCircuitMinutes: 60,
      marketIndexJobEnabled: true,
      nasdaqEnabled: true,
      notificationAckSecret: 'your-ack-secret-0123456789',
      notificationJobEnabled: true,
      notificationTickMinutes: 15,
      openFoodFactsTimeoutMs: 2000,
      openFoodFactsUrl: 'https://world.openfoodfacts.org',
      openFoodFactsUserAgent: 'LifePlanner/1.0',
      perfCountQueries: false,
      port: faker.internet.port(),
      ptaxEnabled: true,
      sentryDsn: undefined,
      sentryEnabled: false,
      sentryEnvironment: undefined,
      sentryTracesSampleRate: 0,
      sessionIdleTtlSeconds: 172800,
      stockForecastGateTtlMs: 60000,
      swaggerEnabled: true,
      travelCalendarFeedMaxEvents: 1000,
      travelCalendarFeedRatePerHour: 60,
      travelCalendarFeedSecret: 'your-calendar-secret-0123456789-abcdef',
      travelCalendarGoogleSubscribeEnabled: false,
      tripBookingMaxAttachments: 10,
      vapidPrivateKey: undefined,
      vapidPublicKey: undefined,
      vapidSubject: undefined,
      versionCheckTtlSeconds: 600,
      versionRepoApi: undefined,
      versionRepoApp: undefined,
      weatherCircuitMinutes: 15,
      weatherDailyCallLimit: 2000,
      weatherEnabled: true,
      weatherProvider: 'open-meteo',
      yahooEnabled: true,
    };
    return this;
  }

  // Builder methods

  withCorsOrigins(corsOrigins: string) {
    this.value.corsOrigins = corsOrigins;
    return this;
  }

  withDbHost(dbHost: string) {
    this.value.dbHost = dbHost;
    return this;
  }

  withDbName(dbName: string) {
    this.value.dbName = dbName;
    return this;
  }

  withDbPassword(dbPassword: string) {
    this.value.dbPassword = dbPassword;
    return this;
  }

  withDbPort(dbPort: string) {
    this.value.dbPort = dbPort;
    return this;
  }

  withDbUser(dbUser: string) {
    this.value.dbUser = dbUser;
    return this;
  }

  withEnvironment(environment: string) {
    this.value.environment = environment;
    return this;
  }

  withJwtExpiresIn(jwtExpiresIn: number) {
    this.value.jwtExpiresIn = jwtExpiresIn;
    return this;
  }

  withJwtSecret(jwtSecret: string) {
    this.value.jwtSecret = jwtSecret;
    return this;
  }

  withPort(port: number) {
    this.value.port = port;
    return this;
  }

  withSessionIdleTtlSeconds(sessionIdleTtlSeconds: number) {
    this.value.sessionIdleTtlSeconds = sessionIdleTtlSeconds;
    return this;
  }
}

export default EnvServiceFixture;
