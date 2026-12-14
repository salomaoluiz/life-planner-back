import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';

import { Database } from '@shared/infra/db/Database';

import { AckSigner } from './infra/ack-token';
import { BuildInfoReader } from './infra/build-info';
import { CalendarTokenSigner } from './infra/calendar-token';
import { Embeddings } from './infra/embeddings';
import { EnvModule } from './infra/env/env.module';
import { EnvService } from './infra/env/env.service';
import { FileTokenSigner } from './infra/file-token';
import { GithubReleases } from './infra/github';
import { CacheControlInterceptor } from './infra/http/cache-control';
import { AllExceptionsFilter } from './infra/http/filters/all-exception-filter';
import { JwtAuthGuard } from './infra/http/guards/JwtAuthGuard';
import { ImageProcessor } from './infra/image';
import { NestJwtProvider } from './infra/jwt/nest';
import { Llm } from './infra/llm';
import { Logger } from './infra/logger';
import { BcbIndexes } from './infra/market-index/bcb';
import { PgNotifier } from './infra/notifier';
import { OpenFoodFacts } from './infra/open-food-facts';
import { BcryptHasher } from './infra/password-hasher/bcrypt/BcryptHasher';
import { PushSender } from './infra/push';
import { B3Events } from './infra/quotes/b3';
import { BrapiQuotes } from './infra/quotes/brapi';
import { FinnhubQuotes } from './infra/quotes/finnhub';
import { FxRates } from './infra/quotes/fx';
import { NasdaqQuotes } from './infra/quotes/nasdaq';
import { PtaxRates } from './infra/quotes/ptax';
import { YahooQuotes } from './infra/quotes/yahoo';
import { Scheduler } from './infra/scheduler';
import { LocalFileStorage } from './infra/storage';
import { OpenMeteo } from './infra/weather/open-meteo';
import { FakeOpenMeteo } from './infra/weather/open-meteo/fake';

@Global()
@Module({
  exports: [
    'ILogger',
    'IJwtProvider',
    'IPasswordHasher',
    'IGithubReleases',
    'IBuildInfo',
    'IBrapiQuotes',
    'IFinnhubQuotes',
    'INasdaqQuotes',
    'IFxRates',
    'IB3Events',
    'IPtaxRates',
    'IYahooQuotes',
    'IBcbIndexes',
    'IEmbeddings',
    'ILlm',
    'IOpenFoodFacts',
    'IOpenMeteo',
    'IScheduler',
    'INotifier',
    'IPushSender',
    'IAckSigner',
    'IFileStorage',
    'IImageProcessor',
    'IFileTokenSigner',
    'ICalendarTokenSigner',
    Database,
    EnvModule,
  ],
  imports: [EnvModule, JwtModule.register({}), ScheduleModule.forRoot()],
  providers: [
    Database,
    { provide: 'ILogger', useClass: Logger },
    { provide: 'IJwtProvider', useClass: NestJwtProvider },
    { provide: 'IPasswordHasher', useClass: BcryptHasher },
    { provide: 'IGithubReleases', useClass: GithubReleases },
    { provide: 'IBuildInfo', useClass: BuildInfoReader },
    { provide: 'INotifier', useClass: PgNotifier },
    { provide: 'IPushSender', useClass: PushSender },
    { provide: 'IAckSigner', useClass: AckSigner },
    { provide: 'IFileStorage', useClass: LocalFileStorage },
    { provide: 'IImageProcessor', useClass: ImageProcessor },
    { provide: 'IFileTokenSigner', useClass: FileTokenSigner },
    { provide: 'ICalendarTokenSigner', useClass: CalendarTokenSigner },
    { provide: 'IBrapiQuotes', useClass: BrapiQuotes },
    { provide: 'IFinnhubQuotes', useClass: FinnhubQuotes },
    { provide: 'INasdaqQuotes', useClass: NasdaqQuotes },
    { provide: 'IFxRates', useClass: FxRates },
    { provide: 'IB3Events', useClass: B3Events },
    { provide: 'IPtaxRates', useClass: PtaxRates },
    { provide: 'IYahooQuotes', useClass: YahooQuotes },
    { provide: 'IBcbIndexes', useClass: BcbIndexes },
    { provide: 'IEmbeddings', useClass: Embeddings },
    { provide: 'ILlm', useClass: Llm },
    { provide: 'IOpenFoodFacts', useClass: OpenFoodFacts },
    {
      inject: [EnvService],
      provide: 'IOpenMeteo',
      useFactory: (env: EnvService) =>
        env.weatherProvider === 'fake' ? new FakeOpenMeteo() : new OpenMeteo(),
    },
    { provide: 'IScheduler', useClass: Scheduler },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_INTERCEPTOR, useClass: CacheControlInterceptor },
  ],
})
export class SharedModule {}
