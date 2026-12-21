# Conventions, lint & workflow

## Naming (actual repo practice)

| Kind                             | Naming                                           | Example                                                   |
| -------------------------------- | ------------------------------------------------ | --------------------------------------------------------- |
| Entity                           | PascalCase + `Entity`                            | `UserEntity.ts` or `CategoryEntity/index.ts`              |
| Use case                         | PascalCase + `UseCase`, dir with `index.ts`      | `SignUpByEmailUseCase/index.ts`                           |
| Application DTO                  | PascalCase (use-case name)                       | `application/dto/UpdateUser.ts`                           |
| Repository interface             | `I` + PascalCase                                 | `IUserRepository.ts`                                      |
| Repository / datasource / mapper | PascalCase dir (`<Name>Repository/index.ts`)     | `UserRepository/index.ts`, `UserMapper/index.ts`          |
| Datasource interface             | `I` + PascalCase                                 | `data/repository/datasource/IUserDatasource.ts`           |
| Controller / service / module    | kebab-case + suffix                              | `auth.controller.ts`, `user.service.ts`, `user.module.ts` |
| API DTO                          | kebab-case + `.dto.ts`                           | `update-user.dto.ts`                                      |
| Tests / mocks / fixtures         | `.test.ts` / `.mocks.ts` / `<Entity>.fixture.ts` | `index.test.ts`, `UserEntity.fixture.ts`                  |

Module folders: `user`, `family`, `finance`, `stock`. API: `src/api/<name>/v<N>`.

## ESLint / Prettier rules that bite

- **perfectionist**: object keys, interface/type members, class members, union types, named imports/exports, enum members **sorted alphabetically**. Class member order: static props → private/protected props → props → constructor → static methods → protected → private → public methods → accessors. Union types put `null`/`undefined` first (`null | User`, `undefined | UserEntity`).
- **Import groups** (blank line between, alphabetical inside): 1) builtin/external 2) test utils 3) internal aliases (`@api @auth @db @family @finance @shared @stock @user`) 4) relative (`./`).
- `no-restricted-imports`: no `../../` (use aliases); outside `src/shared/infra` external libs only via `@shared/infra` (exceptions: `zod`, `nestjs-zod`, `@nestjs/*`, `jest`, `@faker-js/*`).
- Prettier: single quotes, trailing commas `all`, print width 100, semicolons.
- TS strict, target ES6, CommonJS, decorators on. No `any`.
- Default export for entities/fixtures; named exports for use cases, controllers, services, modules, datasources, repositories.

## Monitoring env (spec 106)

`SENTRY_DSN`, `SENTRY_ENABLED`, `SENTRY_ENVIRONMENT`, `SENTRY_TRACES_SAMPLE_RATE` are runtime variables; `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_URL` are Docker build args used only to upload source maps (never in the runtime image). Placeholders only in `.env.example`.

## Workflow

- Commands: `yarn start:dev`, `yarn build`, `yarn test`, `yarn test:cov`, `yarn lint`, `yarn prettier(:fix)`, `yarn type-check`. Yarn 1.22 (`packageManager`), Node from `.nvmrc` (24.x).
- Husky: `pre-commit` → `yarn lint-staged` (lint + prettier on staged files), `yarn type-check`, related tests; `pre-push` → `yarn lint`, `yarn test --coverage`. Fix what they report; don't use `--no-verify`.
- Heavy steps (lint, type-check, tests, perf, E2E) never run side by side: the hooks and `yarn perf` / `yarn perf:check` / `yarn e2e` go through `scripts/hooks/run-heavy.mjs`, which takes one machine-wide lock (`$TMPDIR/life-planner-heavy.lock`, shared by both repos; waiting prints `Waiting for … (pid N)`, a dead holder is taken over, nested calls run directly). Jest uses `JEST_MAX_WORKERS` workers (default 2) and `workerIdleMemoryLimit: 1GB`; raise it for one run with `JEST_MAX_WORKERS=4 yarn test`. There is no switch to skip the lock in the hooks (fix-12).
- Hooks and caches (fix-13): `yarn lint` runs `eslint --cache --cache-strategy content` and `yarn type-check` is incremental (`tsc --incremental`), both with their cache under `node_modules/.cache/` (CI starts fresh). The `pre-push` runs `yarn lint` and `yarn test --coverage` through `scripts/hooks/verified.mjs <name> -- <command>`: on a clean working tree, if `.git/life-planner-verified/<name>-<HEAD tree hash>` exists it prints `<name>: already passed on this tree, skipped` and exits 0; otherwise it runs the command (through `run-heavy`) and writes the stamp only when it passed on a clean tree. Any change to the tree misses the stamp; stamps older than 7 days are removed. Fix loops use `yarn lint:changed` (eslint on the `.ts` files changed against `origin/main`, plus uncommitted and untracked) and `yarn test:changed` (`jest --changedSince=origin/main`), both through `run-heavy`; the full suites run once per tree.
- Conventional commits (`feat:`, `fix:`, `test:`, `chore:`, `docs:`, optional scope e.g. `feat(user): …`).
- Docker: multi-stage `Dockerfile` (builder: `prisma generate` + build; runtime: production deps only, non-root, `prisma migrate deploy && node dist/src/main`; the Nest build output is `dist/src/main.js`), `docker-compose.yml` (staging, port 1009, env from `.env`, health check on `/api/health`) and `docker-compose.prod.yml` (production, port 1015, `SWAGGER_ENABLED=false`; no backup service, the owner's automation covers the database; every variable from the Portainer stack environment, required ones fail fast). Release flow: merge to `main` → Portainer "Pull and redeploy"; migrations must stay additive. Runbook: `docs/production.md`.
- Versioning (rule 16): `yarn version:check` (`scripts/check-version.mjs`) runs on `pre-push` and in the `version-check` CI workflow; the `release` workflow tags `vX.Y.Z` and creates the GitHub release from the `CHANGELOG.md` section when `main` gets a new version. Nothing ever pushes to `main`.
- **Secrets/personal data check before every commit** (golden rule 13 in `.claude/CLAUDE.md`): stage files by name, review `git diff --cached`. `.env` is gitignored and never staged.
- Known quirks: `format` script and `test:e2e` reference `test/` while the folder is `tests/`; `README.md` is still the Nest boilerplate; workflows are only `version-check.yml` and `release.yml`.
- `.github/copilot-instructions.md` is the review-time rule set; keep it consistent with these files when patterns change.

## Files volume (spec 152)

The runtime image creates `/data/files` for the non-root user; both compose files mount a named volume there (`life-planner-files`, `life-planner-files-staging`). `FILE_URL_SECRET` has no default and the API refuses to boot without it; add it to the stack environments before deploying. Locally set `FILE_URL_SECRET` and a writable `FILE_STORAGE_PATH` in `.env`.
