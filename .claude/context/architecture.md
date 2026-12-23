# Architecture

## Layers

```
src/
├── main.ts                  # bootstrap: URI versioning, global prefix `api`, Swagger at /swagger
├── api/                     # HTTP layer (controllers, services, API DTOs)
│   ├── api.module.ts        # imports HealthModule + auth/user API modules
│   ├── health/              # GET /api/health (public, terminus)
│   ├── auth/                # auth.module.ts + v1/ (controller, service, dto/)
│   └── user/                # user.module.ts + v1/ (controller, service, dto/)
├── modules/                 # bounded contexts
│   ├── app.module.ts        # imports ApiModule + SharedModule
│   └── {user|family|finance|investment|stock}/
└── shared/                  # cross-cutting
    ├── shared.module.ts     # @Global: ILogger, IJwtProvider, IPasswordHasher, Database, APP_FILTER, APP_GUARD
    ├── application/use-case/types.ts   # UseCase<Output>, UseCaseWithParams<Input, Output>
    ├── domain/              # shared entities (OwnerEntity, OwnerType) + errors (ValidationError)
    └── infra/               # env, db, jwt, logger, password-hasher, uuid, validation, http (guards/filters/decorators)
```

Dependency direction: `api → modules/*/application → modules/*/domain ← modules/*/data → shared/infra`.

**`api` is the entrance, working as a BFF**: it is deliberately separate from `modules/` so one endpoint can reach several modules at once (e.g. finance + stock + family), whether a simple CRUD or an aggregated call. Its services only call use cases exported by modules and aggregate/shape the results; they never touch repositories/datasources and hold **no business rules** (those stay in the module's use cases/entities). Domain modules must not import each other — cross-module composition happens only in `api`.

Deferred decisions (decide when the first case appears, then document here): writes spanning several modules (transaction/consistency strategy) and partial failures on aggregated reads (fail whole call vs. partial data).

## Module layout (`src/modules/<module>/`)

```
application/
  dto/<UseCase>.ts                 zod schema + Input/Output types
  use-case/<Name>UseCase/{index.ts,index.test.ts,index.mocks.ts}
domain/
  entity/<Name>Entity[/index.ts] (+ .test/.mocks) and entity/mocks/<Name>Entity.fixture.ts
  repository/I<Name>Repository.ts + index.ts (barrel)
data/                              only for modules with persistence
  datasource/<Name>Datasource/{index.ts,index.test.ts,index.mocks.ts}
  datasource/mapper/<Name>Mapper/index.ts
  repository/<Name>Repository/{index.ts,...}
  repository/datasource/I<Name>Datasource.ts   (interface the repository depends on)
<module>.module.ts
```

Request flow: `Controller` (validate, extract `req.user.id`) → `Service` (api layer; maps use-case output to API output) → `UseCase` → `I…Repository` → `…Repository` → `I…Datasource` → `…Datasource` (Prisma) → Postgres. Entities cross repository boundaries; Prisma rows cross only datasource↔mapper.

## Wiring a module (see `user.module.ts`)

- `providers`: the use cases + `{ provide: 'I<Name>Repository', useClass }` + `{ provide: 'I<Name>Datasource', useClass }`.
- `exports`: the use cases only.
- An `api/<name>/<name>.module.ts` imports the domain module(s) and declares the controllers + services of each version in `api/<name>/v<N>/`; import it in `ApiModule`. See `api.md`.
- New domain module → add it to the aliases (see below) and, if it needs shared infra, rely on the `@Global` `SharedModule` (don't re-provide Database/Logger/JWT).

## DI tokens in use

`'ILogger'`, `'IJwtProvider'`, `'IPasswordHasher'` (shared, global) · `'IUserRepository'`, `'IUserDatasource'`, `'IPasswordHasherRepository'` (user module). Interface type + string token with the same name.

## Path aliases (tsconfig.json AND jest.config.js `moduleNameMapper` AND `eslint/rules/constants.mjs`)

`@/*`→`src/*` · `@shared/*` · `@api/*` · `@user/*`, `@family/*`, `@finance/*`, `@investment/*`, `@stock/*`, `@api-token/*` (spec 165) → `src/modules/<x>/*` · `@auth/*`→`src/modules/auth/*` (reserved, folder doesn't exist) · `@db/*`→`generated/prisma/*` (Prisma client; generated, gitignored — run `yarn prisma generate`).

Adding a new module alias = update **all three** places (tsconfig `paths`, jest `moduleNameMapper`, `internalModules` in `eslint/rules/constants.mjs`), otherwise lint, tests or build break.

## Where does it go?

| New thing                           | Location                                             |
| ----------------------------------- | ---------------------------------------------------- |
| Business rule / orchestration       | `modules/<m>/application/use-case/<Name>UseCase/`    |
| Concept with identity/invariants    | `modules/<m>/domain/entity/`                         |
| Persistence contract                | `modules/<m>/domain/repository/I<Name>Repository.ts` |
| Prisma query                        | `modules/<m>/data/datasource/`                       |
| HTTP route, request/response schema | `api/<name>/v<N>/`                                   |
| Wrapper around an npm lib           | `shared/infra/<name>/` (+ interface in `types.ts`)   |
| Used by 2+ modules, domain-level    | `shared/domain` / `shared/application`               |

## Investment module and the cross-module write (spec 102)

`src/modules/investment` (`@investment/*`; `InvestmentModule` exports its use cases) owns assets, operations, fees and valuations. A buy or sell optionally creates ONE paid finance row (category `INVESTMENT_CONTRIBUTION`/`INVESTMENT_REDEMPTION`), which must change in the same database transaction as the operation. Modules still do not import each other, so there is no shared unit of work: `InvestmentDatasource.writeOperation` runs one Prisma `$transaction` that locks the asset, locks the accounts in ascending id, writes `investment_*`, writes the `financial_transactions` row and applies the `ledger_balance` increments through `data/datasource/financeLink` (the same rule as finance's `ledgerDeltas` for a PAID row: INCOME adds, EXPENSE subtracts, one increment per account). The category ids are mirrored in `domain/entity/SystemCategories` and in `domain/enum/Currency` (tests pin both against finance). The api layer aggregates: `TransactionService.findById` calls `FindOperationByTransactionIdUseCase` to add `investment: { assetId, operationId }`. Position math is the pure `PositionCalculator` over `Decimal8` (`@shared/infra/decimal`, scaled `bigint`, `tsconfig` target ES2020); the never-negative rule runs inside the write transaction. The next specs that write finance rows (dividends) reuse this pattern.

## Activity module (spec 127)

`src/modules/activity` (`@activity/*`) owns the history tables, the read use cases and the retention. `src/api/activity` holds the read controller, the retention job and the recorder (`ActivityRecorderInterceptor` + `RecordsActivity` + `descriptors.ts`). The interceptor takes only `Reflector` and `ModuleRef` and resolves `Database`, `RecordActivityUseCase`, `ReadActivity*UseCase` and `FindUserByIdUseCase` when a decorated route runs, so a controller needs no extra imports. `ActivitySnapshotDatasource` is the only place that reads other modules' tables (read-only projections).

## Travel module (spec 143)

`src/modules/travel` (`@travel/*`; `TravelModule` exports its use cases) owns trips, destinations and travelers. It never imports another module: the API layer resolves the owners, the family members and the icon catalog and passes them in. Family and account hooks live in `FamilyAPIModule` / `FamilyMemberAPIModule` / `UserAPIModule`. The alias is in `tsconfig.json`, `jest.config.js` and `eslint/rules/constants.mjs`.

`src/modules/routine` (`@routine/*`; `RoutineModule` exports its use cases, spec 173) owns routines and tasks and also imports no other module: `RoutineService` (`src/api/routine`) passes the readable owners, the accepted family member ids (a loader callback) and the icon catalog. The same three files carry the `@routine` alias. Family delete, member removal and account deletion call it from `FamilyAPIModule` / `FamilyMemberAPIModule` / `UserAPIModule`.
