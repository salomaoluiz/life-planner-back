# Performance guardrail (backend)

Rule: `.claude/CLAUDE.md` rule 17. Specs: 065 (query counts), 066 (timing, payload, concurrency, EXPLAIN), 068 (rules), 069 (pool waiting in the concurrency scenario), 093 (read-only tests on a pinned dataset).

## Read-only tests on a pinned dataset (spec 093)

- Perf tests only read: no test creates, updates or deletes anything. Write routes stay in the registry as `unmeasured`.
- `yarn perf:seed` builds the base user's dataset (default user `perf-base-user@example.com`, password from `PERF_USER_PASSWORD`). Every date hangs from `anchorDate` in `perf/seed.config.json` and every recurrence ends at the anchor, so reads never materialize rows. The seed stores a `fingerprint` (list sizes) in `perf/seed.manifest.json`.
- `yarn perf` and `yarn perf:check` take the machine-wide heavy-step lock (`scripts/hooks/run-heavy.mjs`, fix-12): they wait while another heavy command runs in either repo.
- Before measuring, `yarn perf` and `yarn perf:check` verify the fingerprint; a difference exits `2` (`perf dataset drifted (...): run yarn perf:seed --reset`). A changed `perf/seed.config.json` also exits `2` (`run yarn perf:seed --reset`): the seed never tops up over old data.
- Exception (spec 085): `perf/write-transactions.perf.test.ts` writes, but only under a throwaway user it signs up itself (never the base user, so the fingerprint is untouched) and deletes that user in `afterAll`. It checks `maxQueriesInTx` of the transaction write routes and a 10+10 parallel-create run. Write routes stay `unmeasured` in the registry.
- Notices (fix-10): the perf user owns a fixed set of 4 notices (3 `SUMMARY` of 20 items, 1 `URGENT`, `scripts/perf/measure/notices.ts`). `yarn perf` and `yarn perf:check` delete that user's notices (only the manifest's `userId`) and recreate the set right before measuring, and `perf:check` verifies it again at the end (`perf dataset drifted (notices: expected 4, found N)`). Why: the tick job writes a daily summary with every expiring seeded lot (~700 items, ~15 KB a day), so `GET /notifications` grew with the days the local API had been running.
- Changing the dataset (config, anchor, volumes) means `yarn perf:seed --reset` and a reviewed re-baseline of the budgets in the same PR.

## Commands

- `yarn perf --changed`: modules touched by the diff (against `origin/main`, plus uncommitted and untracked files). `src/shared/`, `prisma/`, `package.json` and `yarn.lock` select every module.
- `yarn perf --all`, `yarn perf --module <activity|family|finance|health|investment|notification|stock|user|version>`, `--dry-run` (shows the selection only).
- `yarn perf --module <m> --update-baseline`: writes the measured numbers into the budgets (the ratchet, see below).
- `yarn perf:check` runs only the timing, payload, concurrency and EXPLAIN part (`scripts/perf/check/*`).
- `yarn perf:seed` fills the local perf data set (`perf/seed.config.json`); `yarn perf` seeds what is missing on its own; a changed config needs `--reset`.
- Exit codes: `0` passed, `1` a budget failed, `2` could not run (guard refused the environment, seed or build failed). On `2`, report its one-line reason and never claim the change was checked.

## Reading the result

Read only `perf-report/summary.md` (git-ignored). It ends with `PERF PASSED: N/N` or `PERF FAILED: N/N` and lists each failure with its module and route. Open other files in `perf-report/` only for a failure named there.

## Registry

`perf/budgets/<module>.json`, one entry per route, key `METHOD /path` (optionally `#scenario` suffix):

| Field                                  | Meaning                                                                                                                                                                             |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kind`                                 | `read` or `unmeasured` (needs `reason`; every write route is `unmeasured`)                                                                                                          |
| `scenario`                             | name of the seeded scenario the measurement uses                                                                                                                                    |
| `maxQueries`                           | max Prisma queries for one request                                                                                                                                                  |
| `maxBytes`, `p50Ms`                    | payload and median latency budgets (`null` when not measured)                                                                                                                       |
| `indexes`, `table`, `seqScanException` | expected indexes for EXPLAIN; a sequential scan needs a justification                                                                                                               |
| `knownException`                       | a budget above the default limit (for example a list over 256 KB), naming the spec that removes it                                                                                  |
| `revalidate`                           | spec 092: measured as a conditional GET (the ETag of the warm-up response sent back); must answer 304 within `maxQueries` (3: auth, owners, versions). Skipped by `yarn perf:check` |

A route without an entry fails `yarn test` (`scripts/perf/registry.coverage.test.ts`): add the entry in the same PR as the route, then `yarn perf --module <m> --update-baseline`.

## Ratchet and exceptions

- `--update-baseline` only lowers a budget silently. Raising one needs a reason in the PR description and the owner's review.
- A `knownException` or `seqScanException` always names the spec that removes it.
- Lists have a period or pagination. Money data is never cached with `max-age`; use `private, no-cache` plus validation.

## When the check fails on `main` (spec 104.1)

`yarn perf:check` prints `db round-trip N ms` (p50 of `SELECT 1`) and `dataset fingerprint: matches` at the top of its report; every timing failure ends with `(db round-trip N ms)`, and a route that was measured twice shows `retried (first X ms)`. A failure is one of three causes:

- **Data drift:** the fingerprint check exits 2 before any timing line (`perf dataset drifted (...)`). Fix: `yarn perf:seed --reset` (about 13 minutes; only for drift, never "to see"). Something wrote to the base user's data: the E2E suite or `DELETE /user/me` on the perf user.
- **Stale baseline:** a payload failure (`response is N bytes, over maxBytes M`) or a timing failure with a constant offset after a merged spec added a field or a filter. Fix: `yarn perf --module <m> --update-baseline`, with before/after in the PR for the owner's review.
- **Environment:** timing only, with a high or varying `db round-trip`. Run the check three times with nothing else running; a payload or EXPLAIN failure is never environment (it is never retried).

Before calling a failure pre-existing (rule 19), run `yarn perf:check --module <m>` on `origin/main` and read the last merged PR's Verification section.

## PR block

Copy into the PR description (template: `.github/pull_request_template.md`): modules checked, the final summary line, and before/after of any changed budget.

The runner measures `bytes` uncompressed (`Accept-Encoding: identity`; budgets are in it) and prints an informational `wireBytes` (gzip size of the same body, spec 072).
