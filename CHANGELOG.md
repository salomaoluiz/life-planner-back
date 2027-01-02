# Changelog

All notable changes to this project are documented here, newest first.
Format: [Keep a Changelog](https://keepachangelog.com).

## [9.54.0] - 2027-01-04

### Added

- Habits with a daily quantity goal (spec 191): a task of a personal routine (`INTERVAL` + `CALENDAR`) takes an optional `goal { amount, unit, unitLabel?, step? }` (glasses, ml, pages, minutes, hours, km, steps, times or a custom unit) on the task create, update, batch and template writes; task views carry `goal`.
- New routes `GET /routines/tasks/:taskId/goal-days/:dueDate`, `POST .../goal-days/:dueDate/entries` (idempotent with `clientId`), `DELETE .../entries/last` and `DELETE /routines/goal-entries/:entryId`: the day turns `DONE` by itself at the goal (stock and expense as any done mark) and goes back when an entry is deleted; a manual `DONE` answers `GOAL_TASK_USE_ENTRIES`.
- The day, week, overdue and home reads carry `goal { goal, unit, step, total }` per occurrence, and the task history carries the stored goal per day plus a 30 day `goalSeries` with its average.
- The exact-time reminder and the late alert of a goal task go only while the goal is not reached and say "Ler: 12 de 20 páginas"; the daily summary gains a "Hábitos" line; the presets "Drink water" and "Read" carry goals.
- Migrations `20270104100000_routine_goal_enums` and `20270104100100_routine_habit_goals` (additive; not applied here).

## [9.53.0] - 2027-01-03

### Added

- Comments on one occurrence of a routine task (spec 190): each task and date holds a small conversation (text up to 500 characters, @mentions of family members, edit and delete your own, a read state per person). New routes `GET|POST /routines/tasks/:taskId/occurrences/:dueDate/comments`, `PUT .../comments/read` and `PATCH|DELETE /routines/comments/:commentId`.
- `PUT /routines/tasks/:taskId/marks/:dueDate` accepts an optional `comment` written in the same transaction as the mark (a skip or a "mark by" with a note); an invalid comment writes nothing.
- The day, week, overdue and task history reads carry `comments { count, unread }` per occurrence, and the routine detail carries `commentCount` on the routine and on each task.
- New `ROUTINE_COMMENT` push (on by default): a mention or a comment on a task you own, grouped in a 5 minute window; a deleted comment leaves a notice that was not pushed yet.
- Migrations `20270103100000_routine_comment_enums` and `20270103100100_routine_occurrence_comments` (additive).

## [9.52.0] - 2027-01-02

### Added

- A per-family, opt-in "points and rewards" game between adults (spec 189): while it is on, each `DONE` mark of a family task earns points to the person who did it (weight 1 to 5 = 5, 10, 20, 35, 50, stored on the mark so a later weight change never rewrites them); undo or skip takes them back and personal routines never earn.
- Each member has a balance, a reserved amount and an available amount (the balance may go negative); the family has rewards, a member asks for one and another member confirms or refuses it (`POINTS_DISABLED`, `NOT_ENOUGH_POINTS { available }`, `REWARD_NAME_TAKEN`, `REWARD_LIMIT`, `REDEMPTION_NOT_OPEN`, `NOT_ALLOWED_OWN_REQUEST`); requests run under a lock of the family, so two requests cannot overspend.
- A monthly family goal that repeats until changed, with one push per month when it is reached; the new `ROUTINE_POINTS` push (on by default) covers requests, answers and the goal.
- New routes `GET /routines/points`, `GET /routines/points/ledger`, `PUT /routines/points/settings`, `PUT|DELETE /routines/points/goal`, `POST|PATCH|DELETE /routines/rewards`, `POST /routines/rewards/:id/redemptions` and `POST /routines/redemptions/:id/confirm|refuse|cancel`; the mark answer and the day, week, overdue and Home reads carry `points`, the day read `summary.pointsRequestsToAnswer` and Home the goal line.
- A member who leaves has their open requests cancelled (`MEMBER_LEFT`); deleting a family purges its points data and deleting an account drops the open requests and keeps the closed ones with their name snapshots.

## [9.51.0] - 2027-01-01

### Added

- A routine task with an interval frequency can carry a recurring expense plan (value, category, account or card): it is stored as a finance recurrence the task drives, projected in Finances and never made real by the calendar (spec 188).
- Marking the task done turns the open occurrence into a real, unpaid expense dated on the done day, linked to the routine and the task; the next forecast follows the task (from the last time done, or the calendar rhythm). Skipping creates nothing.
- Undoing the mark deletes only the expense that mark created; a paid expense answers `409 EXPENSE_ROW_PAID` and the mark stays.
- Finances refuses series-wide edits, splits and deletes of a task-driven series with `422 SERIES_MANAGED_BY_ROUTINE { routineId, taskId }` ("Only this one" still works); recurrences, projections and transactions carry `routineManaged`.
- Archiving or deleting the task or routine, removing the plan, archiving the account or card and moving the routine to another owner end the plan (the owner move says how many in `expensePlansEnded`); the routine reads carry `expensePlan` on each task.

## [9.50.2] - 2026-12-31

### Fixed

- Every refusal of the calculated fixed income routes (contribution or adjustment out of range, redemption, terms, rates, preview) now carries a stable `code` and, when useful, `details` next to the same message, so the app can show a specific text (fix 18).
- The grace date refusal of the fixed income terms is now a 422 with a code instead of a bare 400, and a duplicate rate date answers 409 with its date (fix 18).

## [9.50.1] - 2026-12-31

### Fixed

- Duplicate DTO class names in the generated API document are renamed with the travel feature prefix (trip day, itinerary, checklist, settlement, savings goal, currency, home and report responses), and a test now fails when two DTO classes share a name (fix 15).

## [9.50.0] - 2026-12-31

### Added

- The language chosen in the app is saved on the user: `GET /user/me` returns `language` (`en-US`, `pt-BR` or null) and the new `PATCH /user/me` saves it (fix 14).

### Fixed

- Push notices follow the language the user chose; the device language is only used when none was chosen (fix 14).

## [9.49.0] - 2026-12-31

### Added

- Finance expenses can be linked to a routine (and to one of its tasks) from the routine: single transactions, installment plans, recurrences and splits link whole, and the routine lists them by month with the total of what already happened, the planned rows apart, the last 12 months and the split per task (spec 187).
- The routine shows the value of the stock its tasks consumed, apart from the finance total (routine stock movements now store their value).
- Finance rows carry the routine and task they are linked to (`routineId`, `routineTaskId`, `lookups.routines`, `lookups.routineTasks`), and the routine detail counts its linked expenses (`linkedExpenseCount`).
- Links survive archiving and moving a routine; deleting a task moves its expenses to the routine; a member who leaves a family loses the links of their personal rows to its routines.

## [9.48.0] - 2026-12-31

### Added

- Routine tasks take stock items out when they are marked done (spec 186): up to 5 linked items per task, taken out automatically or after asking, in the same transaction as the mark; undoing the mark (or DONE to SKIPPED) puts them back.
- The routine reads show the stock state of each linked item (`OK`, `LOW`, `OUT` or `PAUSED`, how many times it still lasts and the forecast date).
- A stock item lists the routine tasks that use it (`routineTasks`, `routineTaskCount`) and its history shows the routine movements (`reason: ROUTINE`, with the task and who did it).
- The stock forecast counts the scheduled use of linked tasks (`SCHEDULED`) and the owner move of a routine relinks its items by name.

## [9.47.0] - 2026-12-30

### Added

- Rooms per owner (spec 185): `GET|POST /routines/rooms`, `PUT /routines/rooms/order`, `PATCH|DELETE /routines/rooms/:roomId` with 7 suggested rooms seeded on the first read (up to 50 per owner); tasks take an optional `roomId`, and the day, week, overdue and home reads carry `rooms` and `roomId`.
- Count from the last time done: a task can use `scheduleMode: FROM_LAST_DONE` with `lastDoneBefore`; its next date is the last mark plus the interval and it is never missed.
- Maintenance list (`GET /routines/maintenance`) with last and next time per task, a `maintenance` flag (automatic for a month or more), `summary.maintenanceOverdue` on the day read, and a `note` and `doneOn` on marks.
- Templates and presets keep the room name, the mode and the flag; new "Home maintenance" preset (12 presets); moving a routine to a family answers `roomsCleared`, the template batch answers `roomsCreated`.
- Migrations `20261231101600_routine_rooms_and_maintenance` and `20261231101700_activity_routine_room_type` (additive); perf entries for the new reads written, not run (owner review).

## [9.46.0] - 2026-12-30

### Added

- Routine templates (spec 184): `GET /routines/templates?locale=` answers the 11 ready-made templates in 5 groups (pt-BR and en-US, unknown locale answers en-US) and the saved templates of the user and of their families (at most 50 per owner, name unique per owner); `GET|PATCH|DELETE /routines/templates/:id` read, rename or delete one; `POST /routines/:id/save-as-template` saves a routine as a new template (201) or replaces the tasks, color and icon of one (200).
- `POST /routines` accepts `tasks` (1-100) and `templateName` (history only) and creates the routine with its tasks in one transaction, answering `{ item, taskCount }`; without `tasks` nothing changes. `POST /routines/:id/tasks/batch` adds the tasks of a template to a routine, skips the names that already exist and checks the 100 task limit for the whole batch; a weight sent for a personal routine is ignored.
- Migrations `20261231101400_routine_templates` and `20261231101500_activity_routine_template_type` (additive: two tables and one enum value); templates are deleted with their family or account; perf registry entries written, not run (owner review).

## [9.45.0] - 2026-12-30

### Added

- Routines summary report (spec 183): `GET /routines/report?period=WEEK|MONTH&start=&ownerId=` answers the overview with the change against the previous period, the done and missed chart, one card per person (viewer first, then by name, no ranking; covering counted once on each side; load and fair share), the "No fixed owner" line, one row per routine and the highlights (streaks, most missed, turn alerts); `GET /routines/report/person/:userKey` lists what one person did, skipped and missed, and what others did on their turns (at most 500 rows). Former members appear only by an opaque key.
- New push type `ROUTINE_REPORT` (Monday: the week that ended; day 1: the month that ended), one notice per family and one for the personal routines, OFF by default and listed in the notification preferences.
- Migrations `20261231101200_notification_routine_report_type` and `20261231101300_notification_routine_report_default_off` (additive: one enum value, a new column default and one idempotent append to the existing preference rows); perf registry entries written, not run (8 queries for the report, 7 for the person route; the Monday tick adds three grouped reads; owner review).

## [9.44.0] - 2026-12-30

### Added

- Routines task history (spec 182): `GET /routines/tasks/:taskId/history?month=&period=` answers a month calendar of every due date's outcome (done, ahead, skipped, missed, planned, off schedule), the current streak, the record, the completion rate (30 days, 90 days, 12 months), the counts, who did it and what each day offers (undo, mark done, skip). The streak and the rate follow the missed rule of spec 179; archived tasks are frozen at their archive date and the lookback is 12 months.
- `GET /routines/:id` adds `history` (streak and 30 day rate) to every task and archived task, and `scheduleChangedOn` to the task views; editing the frequency or the start date of a task sets it, so the numbers count from the change.
- Migration `20261231101100_routine_task_schedule_changed_on` (additive: one nullable date column); perf registry entries written, not run (the detail goes from 6 to 8 queries, the history route is 6 for a family routine; owner review).

## [9.43.0] - 2026-12-30

### Added

- Routines Home card (spec 181): `GET /routines/home?ownerIds=` answers the card in one read: today's progress of the "Only mine" set (`due`, `done`, `skipped`, `tomorrowDue`), the pending rows (OVERDUE first, then by time, at most 30 with `pendingTotal`), the week goals still open (at most 3 with `weekGoalsTotal`), `myOverdue` (earlier days only) and `incomingRequests`, plus the routine refs of the rows. `400` for malformed or more than 50 ids, `403` for an id the user cannot read.
- Shared pure rules: `OnlyMine.isMine`, `RoutineHomeOrder`, `SwapView.countIncoming` (now also used by the day read) and an optional `before` bound on `myOverdueCount`.
- No migration; perf registry entry for the new read (7 queries for a family user, owner review).

## [9.42.0] - 2026-12-30

### Added

- Routine push notices (spec 180): three notice types on the push service: an on-time reminder for every exact-time task (`ROUTINE_REMINDER`, grouped by recipient and minute, quiet-hours instants dropped), routine lines in the daily summary (`ROUTINE_DAY`: today's tasks and the overdue ones) and an alert type (`ROUTINE_ALERT`: one overdue push 1 hour after the time, and the "did not do the last 3 times" turn alert to the whole family, once per streak).
- Per-routine mute: `GET|PUT /routines/:id/notices` (mute, enabled types, quiet hours and the next reminders with the reason of the skipped ones), `GET /routines/notices/today` (the pushes of today the user would receive) and `muted` on `GET /routines/:id`.
- The notification tick runs a list of reminder sources (travel and routines, each isolated); the summary composer counts routine lines apart ("Hoje: 1 vence, 5 tarefas de rotina").
- Migrations `20261231100900_notification_routine_types` and `20261231101000_routine_notice_mutes` (additive: three enum values, one table and the partial index of the exact-time tasks); perf registry entries written, not run (owner review).

## [9.41.0] - 2026-12-30

### Added

- Routines missed rule and overdue list (spec 179): an unmarked repeating occurrence turns `MISSED` on the earlier of its next due date and 7 days after, and `GET /routines/overdue` lists everything overdue grouped by person with the missed ones of the last 7 days, counts and turn alerts ("did not do the last 3 times"). The day, week and mark reads carry `MISSED` and `missedOn`; the day read keeps only OVERDUE in `previous` (5 at most, with `previousTotal` and `summary.myOverdue`) and the week read adds `alerts` and `weekGoals[].missed`.
- `POST /routines/tasks/:taskId/marks/skip-batch` skips up to 14 open dates of one task at once, all or nothing (`422 MARK_NOT_ALLOWED` with the date and the reason), and a direct owner change on a missed occurrence answers `SWAP_NOT_ALLOWED` with reason `MISSED`.
- No migration; perf registry entries for the overdue read (7 queries for one family) and the skip batch (owner review).

## [9.40.0] - 2026-12-30

### Added

- Routines week grid (spec 178): `GET /routines/week` returns the Monday-Sunday week of the readable owners as a person x day grid (items with their row, people with names, former members, goals of "X times per week" tasks, `showUnassigned`), +-26 weeks, with `422 WEEK_NOT_MONDAY` and `422 WEEK_OUT_OF_RANGE`.
- A mark of a family task that has an owner (rotation, override or single assignee) now stores that owner as `turnUserId`, so a marked single-assignee occurrence on `GET /routines/day` carries the assignee as `turnUserId`.
- No migration; perf registry entry for the new read (8 queries for one family, owner review).

## [9.39.0] - 2026-12-30

### Added

- Routine requests (spec 177): on an occurrence that is theirs a member asks one person or the whole family to take it (`PASS`) or proposes a swap with one occurrence of another member in the next 14 days (`SWAP`); `POST /routines/swap-requests`, `.../:id/accept|refuse|cancel`, `GET /routines/swap-requests` and `GET /routines/swap-options`, with the `SWAP_*`, `MESSAGE_TOO_LONG` and `OWNER_NOT_MEMBER` 422 codes and `409 SWAP_REQUEST_NOT_OPEN|STALE`.
- `PUT /routines/tasks/:taskId/occurrences/:dueDate/owner`: any member changes the owner of one occurrence at once (a per-date override, never the rotation), and `GET /routines/tasks/:taskId/turns` lists the owner, override and request of each due date of a task.
- The owner of an occurrence follows the per-date overrides everywhere: `GET /routines/day` carries `ownerUserId`, `override`, `request`, `canRequest`, `task.weight` and `summary.incomingRequests`, marks store the overridden turn and `GET /routines/balance` moves the weight to the new owner.
- `ROUTINE_SWAP` notices (request, answer, direct change) created with the write and pushed by the existing delivery path; request pushes whose request is no longer open are dropped.
- Migrations `20261231100700_routine_swap_enums` and `20261231100800_routine_swap_requests` (additive: three tables, four enums, enum values); resolved requests are deleted after 90 days by the daily cleanup.

## [9.38.1] - 2026-12-29

### Fixed

- The production API container sends its logs to Loki through its own stack configuration; the stack now requires the `LOKI_URL` variable.

## [9.38.0] - 2026-12-23

### Added

- Routine task weight (spec 176): family tasks carry a weight from 1 to 5 (default 2; `weight` on `POST /routines/:id/tasks` and `PATCH /routines/tasks/:taskId`, on the task view and on the mark), stored on every family mark so past loads stay stable; `422 WEIGHT_INVALID` and `422 WEIGHT_NOT_ALLOWED` (personal tasks keep 2).
- `GET /routines/balance?familyId=&week=`: the planned and done load of each accepted member for one Monday-Sunday week, tasks nobody owns alone, a balanced or unbalanced status and up to 3 suggestions that move a single-assignee task to a lighter member (`422 WEEK_NOT_MONDAY`, `422 WEEK_OUT_OF_RANGE`).
- `PATCH /routines/tasks/:taskId` accepts `expectedAssigneeIds`: when the assignees changed meanwhile it answers `409 TASK_ASSIGNEES_CHANGED` and writes nothing.
- History snapshots of tasks and marks carry the weight; migration `20261231100600_routine_task_weight` (additive: two columns with CHECKs).

## [9.37.0] - 2026-12-23

### Added

- Routine rotation (spec 175): a family task can rotate between 2 to 20 ordered members by occurrence, week or month (`rotation` on `POST /routines/:id/tasks` and `PATCH /routines/tasks/:taskId`, `assignmentMode` and `rotation` on the task view); only the anchor is stored and the turn of any date is computed from the calendar, with the seven `ROTATION_*` 422 codes.
- `GET /routines/day` and the mark answer carry `turnUserId` (and `mark.turnUserId`, plus the additive `task.assignmentMode`, `task.rotationUnit` and `task.rotationNext`); a mark stores whose turn it was.
- A member who leaves a family (or deletes the account) has their rotations re-anchored: the next person takes the turn, one left becomes the single assignee, none left means any member.
- History snapshots of tasks and marks carry the rotation; migration `20261231100500_routine_task_rotation` (additive: two types, two tables, two columns).

## [9.36.0] - 2026-12-23

### Added

- Routine marks API (spec 174): `PUT|DELETE /routines/tasks/:taskId/marks/:dueDate` mark an occurrence done (by the user or by another member) or skipped (reason key and/or text up to 200), replace it, or undo it; stored in `routine_task_marks`, one row per task and due date, with a row lock so two members cannot pass a `TIMES_PER_WEEK` target.
- `GET /routines/day`: the occurrences of a day (today by default, 7 back, 7 ahead) with their state (`PENDING`, `OVERDUE`, `DONE`, `SKIPPED`) in the user's time zone, previous days, next days, week goals and the progress summary; `timeZone` is added to the answer.
- `GET /routines/:id` returns `markCount` on the routine and on each task (the delete confirmation shows how many marks go with it).
- History entity `ROUTINE_TASK_MARK`; migrations `20261231100300_activity_routine_mark_type` and `20261231100400_routine_task_marks` (additive: new type, table, CHECKs and indexes only).

## [9.35.0] - 2026-12-23

### Added

- Routines and tasks API (spec 173): `GET|POST /routines`, `GET|PATCH|DELETE /routines/:id`, `POST /routines/:id/tasks` and `PATCH|DELETE /routines/tasks/:taskId`; a routine is a group with color, icon and a personal or family owner, holding tasks with a frequency (every n days/weeks/months/years, days of the week, times a week, once), a time of day and assignees.
- Pure `RoutineSchedule` (due dates and weekly targets from the frequency) and archive, reactivate, move to a family (personal only) and delete for routines and tasks, with the 422 codes of the contract.
- Activity history module `ROUTINE` (entities `ROUTINE` and `ROUTINE_TASK`); family delete and account deletion remove routines, and a member who leaves loses their assignee rows.
- Migrations `20261231100100_activity_routine_types` and `20261231100200_routines_base` (additive: new tables, types and indexes only).

## [9.34.0] - 2026-12-23

### Added

- New `GET /finance/inbox/upcoming` (spec 172): the "To record" items of the 12 months after the current one, computed on read and never stored, for every active financing (from the schedule, paid-ahead months skipped), goal (from the plan, minus the transfer series already scheduled) and enabled reinvestment (planned incomes rounded up to R$ 50, flagged `estimated`); `GET /finance/inbox` also returns `upcomingOrigins` (the real-open `count` and `items` do not change).
- The month list (`GET /finance/month`, new `locale` query), the daily balances and the dashboard summary, balance series and totals count the upcoming items as projected values (under the "Include To record" switch); in a month after the current one `inbox` lists them as `upcoming: true` rows with a `key` and no `id`.
- Income and income-suggestion writes and reinvestment settings changes now revalidate the finance reads (migration `20261231100000`, additive triggers, no data change).

## [9.33.0] - 2026-12-23

### Added

- Financings can be defined by a fixed installment amount (`installmentAmount`, spec 171): each month the interest and fees are taken and the rest amortizes, so the amortization grows and the number of months comes out of the math; create, edit, preview and `POST /finance/financings/:id/term` take exactly one of `installments`, `monthlyAmortization` or `installmentAmount` (422 `FINANCING_TERM_INVALID`, `FINANCING_INSTALLMENT_TOO_LOW` with the minimum).
- The preview, the list and detail add `termKind`, `installmentAmount`, `belowMinimum`, `minimumInstallment`, the first and next-to-last amortization and the comparison with SAC over the same months; the simulator returns the new amount for "reduce installment".
- New `PAYMENT_CHANGE` event ("Mudar parcela", undone through `DELETE /events/:eventId`) and `previous` on the term history items; the inbox financing panel carries the term kind and the fixed amount; migrations `20261230100000` and `20261230100100` (additive).

## [9.32.0] - 2026-12-22

### Added

- The matrix score is now symmetric: it starts at 50 and each Yes adds and each No subtracts the same weight (the group weight divided by its questions), "Don't know" is neutral; stored review scores keep their value, and `perGroup` now carries `no` and `unknown` (spec 170).
- `POST /investments/assets/:id/reviews` answers 422 `MATRIX_ANSWERS_INCOMPLETE` with `details.missing` while any question of the linked groups is blank (spec 170).
- `GET /investments/assets/:id/review-context`: concentration against optional limits, sector and largest positions, class vs target and price numbers for the review panel, from stored data only (spec 170).
- Optional limits per asset in the portfolio (`maxAssetPortfolioBp`) and in each class (`maxAssetInClassBp`), and a sector per asset (automatic from brapi, editable with `sector` / `sectorAuto`); `yarn investment:sectors:backfill` fills existing assets (spec 170).

## [9.31.0] - 2026-12-22

### Added

- `GET /api/v1/investments/income-series?assetId=` returns `plannedCount` on each series: the number of its incomes not received yet, read with one grouped query for the whole asset (spec 169).

## [9.30.0] - 2026-12-22

### Added

- Savings goals under `/finance/goals`: create, edit, archive and delete, with sources (accounts and investments, cap and mode "whole balance" or "only what comes in"), the monthly amount rounded up to whole reais, a month-by-month history, the plan to the deadline, a live preview and overlap warnings (spec 168).
- The monthly amount is a "To record" item (`source: GOAL`, kinds `TRANSFER` and `CONTRIBUTION`) created on day 1 and lowered as money enters the sources; a transfer or a BUY recorded with `inboxItemId` recalculates it in the same request, and skipping a month is the discard of the item (spec 168).
- The goals list also shows the trip savings goals (161) read only; their arithmetic moved to a shared module with no change of behavior (spec 168).

## [9.29.0] - 2026-12-21

### Added

- Financings (SAC) under `/finance/financings`: create, edit, archive and delete, with the schedule computed on read (constant amortization, interest on the opening balance, monthly fees, rate per month or per year) and a live preview (spec 167).
- The installment of each month is a "To record" item (`source: FINANCING`) created by a monthly job on day 1 and recalculated by every write that changes the schedule; recording it links the row to the financing (spec 167).
- Extra amortizations (reduce installment or reduce term), balance adjustments, term changes with undo, and a simulator of an extra payment (spec 167).
- Payment rows carry `financingId` and `lookups.financings`, and can be unlinked with `financingId: null` (spec 167).

## [9.28.0] - 2026-12-21

### Added

- Open "To record" items now count as projected values: account projected balance, daily balances and month end, month summary and list (`inbox`), dashboard summary, series and totals (with a "without category" bucket), card invoices and limit; `includeInbox=false` turns them off (spec 166).
- Invoices carry `inboxAmount`/`inboxCount` and paying an invoice is never blocked by open items (spec 166).
- API tokens accept a default account or card (`defaultAccountId`/`defaultCreditCardId`, `PATCH /api-tokens/:id`) used when the item `source` matches nothing (spec 166).
- Inbox writes now also bump the finance owner version so cached lists revalidate (spec 166).

## [9.27.0] - 2026-12-17

### Added

- "To record" inbox for pending expenses and incomes: list and count with ETag, discard/restore, and recording into a normal transaction (spec 165).
- Monthly reinvestment per owner: settings with this month's preview, and one reinvestment item rounded up to R$ 50 that follows received investment incomes (spec 165).
- Scoped API tokens (`FINANCE_INBOX_CREATE`) and a token-only `POST /finance/inbox` endpoint for automations and Shortcuts (spec 165).
- Daily summary line for items to record, naming the month's reinvestment on the last day (`FINANCE_INBOX`), and a daily cleanup of closed inbox items after 30 days (spec 165).

## [9.26.0] - 2026-12-17

### Added

- Trip ideas: save trips without dates, with an estimated cost, and plan them later (spec 164).
- Ideas tab (`GET /travel/trips?group=IDEAS`) with when, duration, an estimate total or per person (with the per-day value), a note and places on an idea (spec 164).
- Plan an idea into a dated trip keeping places, travelers, cover, currency, estimate and note; send a `PLANNING` or `CANCELLED` trip back to an idea when nothing dated is linked (`409 TRIP_HAS_DATED_DATA { blockers }`) (spec 164).
- Dated travel routes answer `422 TRIP_IS_IDEA` for an idea, finance pickers and lookups hide ideas, and the activity history records the idea fields (spec 164).

## [9.25.0] - 2026-12-16

### Added

- Trip closing: `GET /travel/trips/:id/closing` lists what is still open after a trip (estimated expenses by card invoice or account, bookings with an amount left to pay, pending settlements, wallet leftover, unpaid expenses) with a money summary, and `closedAt` is set once a completed trip has nothing pending (spec 163).
- Invoice check: `POST /finance/transactions/confirm-amounts` confirms the estimates of one invoice at once (value per row, one bank rate or accept as it is), adds the IOF to each row and stores it apart (`iofAmount`); the remembered IOF % lives in `PUT /travel/closing-preferences` (spec 163).
- "Keep for the next trip" for a wallet leftover (`PUT|DELETE /travel/trips/:id/wallets/:accountId/leftover-kept`) (spec 163).
- The trip report shows the IOF paid and the closing date, the CSV export has an `IOF` column and the Home card of a finished trip gets a "Closing" line (spec 163).
- Daily summary lines when a card invoice with estimated trip expenses closes or is about to be due (`TRAVEL_CLOSING`) (spec 163).

## [9.24.0] - 2026-12-16

### Added

- Planned currency exchange for a trip with a destination currency: wallets (accounts in that currency marked on the trip), currency purchases recorded as transfers, the average cost of each wallet against today's rate, a plan with the amount to buy per month and the amount still to buy (`GET /travel/trips/:id/currency`, `POST .../currency/purchases`, `PUT|DELETE .../currency/plan`, `POST|PUT|DELETE .../wallets`) (spec 162).
- Spending paid from a trip wallet counts at the wallet's average cost in the trip total, budget, day panel, report and savings goal (spec 162).
- Cash count during the trip (`POST .../wallets/:accountId/count`), leftover after the trip, exchange back to reais and its result in the report (spec 162).
- Rate alert: an urgent push when the currency reaches the rate you set, once a day (spec 162).
- The Home card of a trip still to come shows how much currency is left to buy (spec 162).

## [9.23.0] - 2026-12-15

### Added

- Savings goal for a trip: a target (by default the budget total), a deadline, the accounts and investments where the money is, the amount to save per month and an "on track / behind / done" state (`GET|PUT|DELETE /travel/trips/:id/savings-goal`) (spec 161).
- Link a monthly transfer to the goal, with a warning when it is below the amount needed (`PUT|DELETE /travel/trips/:id/savings-goal/transfer`) (spec 161).
- The Home card of a trip still to come shows how much to save this month (spec 161).
- After departure the goal shows the result at the deadline; moving a trip to a family drops the personal sources (spec 161).

## [9.22.0] - 2026-12-15

### Added

- Settle up a trip: record payments between split groups (in or out of Finances), balances after payments, the shortest list of payments, waive small leftovers and "all settled" (`GET|POST /travel/trips/:id/settlements`, `PATCH|DELETE /travel/settlements/:id`) (spec 160).
- Trip settlement rows stay out of income, expenses, trip spending and the budget, and change only through the trip (spec 160).
- The Home card of a finished trip shows what is left to settle (spec 160).

## [9.21.0] - 2026-12-15

### Added

- Split a trip's expenses between travelers: split groups, shared or "ours" expenses (equal, by weights or by amounts), BRL balances per group and expenses paid by guests (`GET /travel/trips/:id/split`, `PUT .../split/shares`, `POST .../guest-expenses`) (spec 159).
- Expenses linked to a trip get the default share while the split is on, and removing a traveler who is in a split answers `409 TRAVELER_HAS_SHARES` until the client confirms (spec 159).

## [9.20.0] - 2026-12-14

### Added

- Weather of a trip: `GET /travel/trips/:id/weather` returns the 16-day forecast and, further away, the typical climate of the same days (10-year average), each day in the right city (itinerary city, the only destination, or the chosen one), never failing the trip when the provider is down (spec 158).
- Weather city of each destination, looked up after a trip is saved (`geoStatus`, `geoLabel` on the trip payload) with `GET .../destinations/:id/city-candidates` and `PUT .../destinations/:id/city` to change it (spec 158).
- `WEATHER` line on the Home trip card for the next 16 days and a "Tomorrow in …" weather sentence in the daily summary of the eve of the trip, from stored forecasts only (spec 158).
- Open-Meteo wrapper with a deterministic fake provider, circuit, daily cap and a daily cache cleanup (`WEATHER_*` environment variables) (spec 158).

## [9.19.0] - 2026-12-14

### Added

- Push reminders for trips: flight 24 h and 3 h before, transport, check-in/check-out, car pickup/return and activities, read in the traveler's time zone and moved before the quiet hours (spec 157).
- Trip lines in the daily summary (checklist deadlines, bookings to book or pay, start/complete suggestions) and urgent notices for no expenses logged, day over budget and total budget warning/over (spec 157).
- New notice kind `REMINDER`, five travel notification types with a `groups` list in the preferences, and a per-traveler mute with `GET|PUT /travel/trips/:id/notices` (spec 157).

## [9.18.0] - 2026-12-14

### Added

- Packing list of a trip: items in free categories with a fixed or per-day quantity that follows the trip dates, shared or for one traveler, "to buy" flag, packed tick and "repack for the return" (`/travel/trips/:id/packing`, `/travel/packing-items`) (spec 156).
- Packing templates: the app's generic "Basic bag" and the owner's own, applied without repeating items, plus "save as packing template" from a trip (`/travel/packing-templates`, `POST /travel/trips/:id/packing/apply`) (spec 156).
- Renaming or merging a category and applying templates appear in the activity history; ticking does not (spec 156).

## [9.17.0] - 2026-12-14

### Added

- Preparation checklist of a trip: items in fixed groups with a deadline counted back from the departure, a responsible traveler and done by/when (`/travel/trips/:id/checklist`, `/travel/checklist-items`) (spec 155).
- Three ready checklist templates (international, domestic, leave the house ready) and the owner's own templates, applied without repeating items (`/travel/checklist-templates`, `POST /travel/trips/:id/checklist/apply`) (spec 155).
- The Home card before the trip gets a `CHECKLIST` line first and shows at most four lines (spec 155).

## [9.16.0] - 2026-12-14

### Added

- `GET /travel/home` returns the trip cards of the Home (before, during and after the trip) in one call, with the placement of the section (spec 154).
- A traveler can dismiss the card of a finished trip (`PUT|DELETE /travel/trips/:id/home-dismissal`); setting the trip back to planning or in progress brings it back (spec 154).

## [9.15.0] - 2026-12-13

### Added

- Each traveler can subscribe to a private calendar link of a trip (bookings, itinerary and the trip itself), copy it, generate a new one or stop sharing it (spec 153).
- Trips and single bookings download as `.ics` files with the times exactly as on the voucher; amounts and payments never go in (spec 153).
- New required setting `TRAVEL_CALENDAR_FEED_SECRET` (spec 153).

## [9.14.0] - 2026-12-12

### Added

- Trip bookings accept attachments (PDF, JPG, PNG, WebP): up to 10 per booking, 15 MB each and 1 GiB per owner, with the photos reduced and stripped of their location (spec 152).
- Attachments open, download and share through short-lived signed links; they can be renamed, reordered and deleted (spec 152).
- Booking lists and the itinerary carry `attachmentCount` (spec 152).
- First file storage of the API: a local volume behind a replaceable wrapper, plus a nightly sweep of orphan files (spec 152).

## [9.13.1] - 2026-12-11

### Fixed

- Deleting an account no longer fails with a 500 for users that have split transactions or transfers: the purge now removes them before the cards, accounts and recurrences they point to (fix-11).
- A test now fails when an owned table is added without a purge, so account deletion cannot silently miss data again (fix-11).

## [9.13.0] - 2026-12-11

### Added

- Bookings of a trip (flight, lodging, car, transport, ticket, insurance, other) with code, local times, address, link, phone, covered travelers and total: `/travel/trips/:id/bookings`, `/travel/bookings/:bookingId` (spec 151).
- Payments link to a booking (`/travel/bookings/:bookingId/links`, `link-candidates`) and show Paid, Scheduled and Left to pay; the finance creates accept `tripBookingId` (spec 151).
- Bookings enter the itinerary by themselves as `BOOKING` items; the trip expenses carry `bookingId` and filter by it (spec 151).

## [9.12.0] - 2026-12-10

### Added

- Day-by-day itinerary of a trip: items (places or free items) with order and optional time, day city and title, "to schedule" places: `/travel/trips/:id/itinerary`, `/travel/itinerary-items/:itemId` (spec 150).
- `PATCH /travel/trips/:id` can move the itinerary together with the trip dates (`shiftItinerary`) (spec 150).
- Places of a trip list the days they are scheduled on (`scheduledOn`) (spec 150).

## [9.11.0] - 2026-12-08

### Added

- Places of a trip: `GET|POST /travel/trips/:id/places`, `PATCH|DELETE /travel/places/:placeId`, visit with date, stars and recommend (`PUT|DELETE /travel/places/:placeId/visit`) (spec 149).
- Places visited across trips: `GET /travel/visited-places` (spec 149).
- Place categories per user or family with suggested ones: `/travel/place-categories` (spec 149).

### Changed

- Trip destinations carry an `id`; `PATCH /travel/trips/:id` keeps a destination (and its places) when the id is sent (spec 149).

## [9.10.0] - 2026-12-08

### Added

- Trip report: `GET /travel/trips/:id/report` returns the total, cost per day and per person, planned × actual per budget line, spending by category, by day, before/during/after, by currency and who paid, all in BRL and computed on read (spec 148).
- Comparison of 2 to 4 trips: `GET /travel/compare?ids=` and `GET /travel/compare/candidates` (spec 148).
- `GET /travel/trips/:id/expenses` accepts `phase=BEFORE|DURING|AFTER` (spec 148).

## [9.9.0] - 2026-12-08

### Added

- Day panel for a trip in progress: `GET /travel/trips/:id/day` answers how much can still be spent today from the budget lines marked "in daily", what was spent today, the rows of today and the pace of each day (spec 147).
- Budget lines and "Others" carry `inDaily`/`otherInDaily` (default on); the budget read adds `perDay` for the planning view (spec 147).
- `GET /travel/trips/:id/expenses` accepts `date=YYYY-MM-DD` (spec 147).

## [9.8.0] - 2026-12-07

### Added

- Trip budget by category: each trip can have a BRL budget of category lines plus an "Others" amount, compared with what was spent (estimated rows included) and what is still planned, with OK, WARNING and OVER states (spec 146).
- `GET|PUT|DELETE /travel/trips/:id/budget`, budget suggestions and a move preview; `GET /travel/trips/:id/expenses` accepts `budgetLineId` to show only the rows of a line or of "Others" (spec 146).
- Moving a personal trip to a family removes the budget lines whose categories the family cannot use (spec 146).
- The activity history records budget changes under Travel (spec 146).

## [9.7.0] - 2026-12-06

### Added

- Travel mode: each traveler can turn the mode on or off per trip, and the app learns which trips are active for the user (spec 145).
- Local-currency expenses on a trip: the amount typed in the trip currency, the day's exchange rate and the BRL estimate are stored together, and the real BRL amount is confirmed later (spec 145).
- `GET /finance/fx-rates` answers the day's rate for a currency; the currencies grew to GBP, ARS, CLP, UYU, MXN, CAD, CHF and JPY (spec 145).
- The trip expenses answer an approximate BRL total, the estimated amounts and a filter for estimated rows; the CSV export gains the original amount, currency, rate and estimated columns (spec 145).

## [9.6.0] - 2026-12-05

### Added

- Trip expenses: finance rows and their groups (installment plans, recurring series, splits, transfers) can be linked to a trip, from inside the trip only; the trip lists them with totals per currency, a "Planned" figure and read-only rows of other members (spec 144).
- Create routes accept an optional trip, and the finance list, invoices, projections and CSV export can be filtered by trip, with a trip chip data and a "Trip" CSV column (spec 144).
- A member who leaves a family loses their personal links to the family's trips (spec 144).

## [9.5.0] - 2026-12-04

### Added

- Travel: trips of a user or a family with destinations, dates, a manual status the app suggests from the dates, travelers (family members or guests by name) and an optional destination currency, with a paged list by group and guest-name suggestions (spec 143).
- Family delete and account deletion remove the trips; a member who leaves a family stays on its trips as a guest (spec 143).
- The activity history lists trip writes under a new "Trips" module (spec 143).

## [9.4.0] - 2026-12-04

### Added

- Fundamental matrix: groups of yes/no questions per owner (weighted or eliminatory, by asset class, with defaults), chosen per asset, with a suggested template and "copy groups from" another owner (spec 142).
- Reviews can carry the answers of the matrix: one stored row per question with a snapshot of its text and group, and a 0-100 score that suggests the asset score (0 when an eliminatory answer is No) (spec 142).
- Per-asset analysis block and a question by review history grid, with the answers that changed (spec 142).

## [9.3.0] - 2026-12-03

### Changed

- Income suggestions exist only for payments with a confirmed date from today on: older or dateless ones are deleted (migration and every job run), and lists and counts leave them out, nearest payment first (fix-8).
- US dividends get their payment date from the NASDAQ public page when Yahoo has none; the new source shows on the data sources screen and can be turned off with `NASDAQ_ENABLED` (fix-8).

## [9.2.0] - 2026-12-03

### Added

- Spaced reviews of investments: a review window per owner spreads the assets over it, one per day, and each review draws the next date again (spec 141).
- "Mark as reviewed" stores a snapshot of the asset, an optional note and a new score; "Postpone 7 days" can be undone for 10 minutes (spec 141).
- Reviews section, summary and per-asset history endpoints, and a reminder of due reviews in the daily summary push (spec 141).

## [9.1.0] - 2026-12-03

### Added

- Target allocation by asset class per owner (`GET /investments/allocation`, `PUT /investments/allocation/targets`): current vs target, gap and status per class, and the ideal weight of each asset inside its class (spec 139).
- Asset score from 0 to 100 (`score` on assets) that sets the weight of an asset inside its class; 0 never receives new money (spec 139).
- "Where to invest" simulator (`POST /investments/allocation/simulate`, settings at `PUT /investments/allocation/settings`): at most N large blocks of at least a minimum amount, from the stored quotes (spec 139).
- The history records changes of targets and simulator settings (spec 139).

## [9.0.0] - 2026-12-02

### Changed

- **Breaking:** a purchase's `closing.by` is now `{ id, name }` with an `expiresAt`, and the lock lasts 3 minutes (spec 138).

### Added

- A purchase closing can be resumed on any device: the wizard saves a draft, another member can take the closing over, and an abandoned closing no longer blocks the purchase (spec 138).

## [8.3.0] - 2026-12-02

### Added

- Shopping mode: a cart row can be marked in unit, kg or liter; an item with stock keeps its unit (spec 137).
- Closing a purchase changes the unit of an empty item to the one chosen, and lists a conflict when stock entered meanwhile (spec 137).
- Price history keeps the unit it was paid in, so last prices and the price chart never mix price per unit with price per kg (spec 137).

## [8.2.0] - 2026-12-02

### Added

- Scanning the same code again adds +1 to the cart row it created, also for products without a stock item; the response carries `rescanned` and Open Food Facts is not asked again (spec 136).
- A cart row without item and list row can be renamed through the row upsert (spec 136).

## [8.1.2] - 2026-12-02

### Fixed

- Shopping cart rows are listed newest first (`checked_at DESC, id DESC`); a row that goes from "Não tinha" back into the cart moves to the top, edits keep the position (spec 135).
- `GET /notifications` returns at most 50 items per notice plus `itemCount` with the real total, so a daily summary of a large account no longer makes the page grow without limit.

## [8.1.1] - 2026-12-02

### Fixed

- Approving an income suggestion with edits no longer answers `400 Validation Failed`: the approve body accepts `withFinance` like create (fix-6).
- A `400` from a refused request now carries `details` (`field`, `code`, `message`) so the client can say which field was refused (fix-6).

## [8.1.0] - 2026-12-02

### Added

- `GET /investments/summary` income gains `plannedCents`, `plannedCount` and `overdueCount`: the month's planned income and the planned incomes already past their payment date (spec 134).
- `GET /investments/incomes` answers `lookups.assets` (id, ticker, name, class of the assets in the page) (spec 134).

### Fixed

- `GET /finance/transactions/description-dictionary` reads only the categories and tags its entries reference, by id and without usage counts (8 statements instead of 10, about 30 ms faster against a remote database); same response.
- The home summary materializes the income series of the month before counting, so recurring occurrences exist even when no other investments read ran (spec 134).

## [8.0.0] - 2026-12-01

### Changed

- Breaking: a stock item aggregates brands. `brand`, `barcode` and `estimatedUnitPriceCents` leave the item; item views carry `brands` and `nextLot`, lots, movements and purchase rows carry `brandId`, barcodes are unique per owner across brands (spec 133).
- ENTRY movements name the brand (`brandId` or `newBrand`; `422 BRAND_REQUIRED` with several brands) and never join a lot of another brand (spec 133).
- Shopping lists show a price hint per brand with the cheapest flagged, estimates follow the brand bought last, closing writes lots and price history per brand and refuses item rows without a brand (`422 ROW_BRAND_REQUIRED`) (spec 133).

### Added

- Brand routes (`/stock/items/:id/brands`), prices per brand, the "Agrupar itens" suggestions, merge and split of items and brands (spec 133).
- Unknown barcodes answer `similarItems` so a client can offer "new brand of an existing item" (spec 133).

## [7.5.1] - 2026-12-01

### Fixed

- Paying a recurring transaction or a stock purchase posting accepts the stored owner and the payment date, so older app builds stop failing with a 422 (fix-5).
- The notification center list reads only the item columns it returns, about 30% faster on a large summary (fix-5).

## [7.5.0] - 2026-12-01

### Added

- Free fallback for market data: quotes, income, corporate events, ticker search and USD-BRL go through ordered chains (Yahoo, B3 provisions, PTAX) with a monthly quota counter for brapi and a circuit breaker, oldest-fetched tickers first (spec 132).
- `GET /investments/data-sources` and `POST /investments/data-sources/{provider}/test`; asset quotes carry `fetchedAt` (spec 132).
- Push type `MARKET_DATA_SOURCE` when brapi reaches 85% or 100% of its quota or a close run leaves assets without a quote (spec 132).

### Changed

- B3 and USD-BRL quotes refresh at 11:05, 13:05, 15:05 and 18:30; one events fetch feeds income and corporate steps and event keys no longer carry the source (spec 132).
- New settings `BRAPI_MONTHLY_LIMIT`, `BRAPI_JOB_SHARE_PERCENT`, `MARKET_DATA_CIRCUIT_MINUTES`, `YAHOO_ENABLED`, `B3_EVENTS_ENABLED`, `PTAX_ENABLED`.

## [7.4.0] - 2026-11-30

### Added

- Push delivery confirmation: every Web Push carries a signed token the web app posts back to the new public `POST /notifications/deliveries/ack`; confirmed deliveries become `DELIVERED` (spec 131).
- Unconfirmed Web Push notices are sent again up to 3 times the same day (30 min, 2 h, 4 h after the previous attempt), stopping when any device confirms, the notice is read or the app is opened; never during quiet hours (spec 131).
- `GET /notifications/devices` returns `hasDeliveries`, `lastDeliveredAt` and `unconfirmedSince` for Web Push devices (spec 131).
- New required setting `NOTIFICATION_ACK_SECRET` while the notification job is enabled (spec 131).

## [7.3.0] - 2026-11-30

### Added

- Card invoices: every purchase that is a part of a split carries `splitId`, `splitPosition` and `descriptionInherited`, and each invoice gets a `splits` summary map (description, date, total, parts, matched parts) so the app can show a split as one purchase (spec 130).

### Changed

- Card invoices: `purchaseCount` is always returned and, like the filtered `matchedCount`, counts a split once; credits are no longer part of those counts (spec 130).

## [7.2.0] - 2026-11-30

### Added

- `GET /finance/transactions/description-dictionary`: a compact dictionary of the last 12 months of descriptions (up to 1,000, with the template of the most recent use and the fixed amount when the last 3 were equal), revalidated with ETag so the app can suggest descriptions offline (spec 129).

## [7.1.0] - 2026-11-27

### Added

- `GET /activity` and `GET /activity/:id/items`: a read-only history of every create, edit and delete done in Finance and Investments (when, who, what, before → after, batch detail), kept for 6 months (spec 127).
- Every write route of Finance and Investments, and the stock purchase close that posts to finance, records its history entry in the same database transaction as the write; automatic writes record nothing.
- `ACTIVITY_RETENTION_DAYS` (default 183) and `ACTIVITY_RETENTION_JOB_ENABLED` (default true) for the daily purge; account and family deletion remove their entries.

### Changed

- Write transactions of Finance and Investments run a few more statements (item read before and after, entry insert); `POST /finance/transactions/import` sends its response after the transaction commits (same status and body).

## [7.0.0] - 2026-11-26

### Changed

- Test pushes (`/notifications/devices/:id/test`) are limited to 5000 per hour instead of 5.
- **Breaking:** `GET /stock/locations` returns a tree (`children`, `parentId`, `color`, `icon`, `owner`, `ownerId`) and the location name is unique per sibling; `owner`/`ownerId` are optional on the category and location lists (none = every readable owner) and `itemCount` counts the subtree (spec 125).

### Added

- Stock categories and locations carry `color` and `icon` (required on create, `ICON_NOT_FOUND` 422); locations nest one level (`parentId`), archive with their children, and the item list filter, owner change and `GET /stock/locations/:id` (`parentId`, `path`) follow the tree (spec 125).
- `PATCH` on a category or location takes `applyToChildren` + `childColors` to restyle the active descendants in one transaction; suggestions take `keys` and create with their color and icon; stock/home icons join the shared catalog (spec 125).
- `DELETE /stock/categories|locations/:id?moveTo=<id>|none` moves the items of the subtree and deletes it in one transaction (`INVALID_MOVE_TARGET` 422; no `moveTo` with items stays 409 `{ itemCount }`) (spec 125).

## [6.7.0] - 2026-11-25

### Added

- Notifications (spec 124): a daily summary push at the time each user chooses (what expires and what is due, urgent first) plus a push on the day for things that become urgent later, with quiet hours; kept for 30 days in a notice center (`GET /notifications`, unread count with ETag, read / read all).
- Preferences (`/notifications/preferences`: types, lead days for bills and invoices, summary time, quiet hours, families) and devices (`/notifications/devices`, test push, Web Push key) for Expo push (iOS/Android) and Web Push.
- Four notice types: closed lot expiring, opened lot expiring (each item's own warning window), bill due and card invoice due. The job is `NOTIFICATION_JOB_ENABLED` (off in staging until `VAPID_*` and `EXPO_ACCESS_TOKEN` are set); removing a member or deleting a family drops their notices.

## [6.6.0] - 2026-11-25

### Added

- Stock forecast (spec 123): each item stores its average consumption and when it reaches the minimum and runs out; items that will not last until the next trip enter their list as `FORECAST` rows with the quantity that refills the ideal.
- Lists get `purchaseIntervalDays` (1-90, `PATCH /stock/shopping-lists/:id`), `nextTripDate` and a suggested interval from the closed purchases.
- Warning when a lot will expire before it runs out (`leftover`), with `POST|DELETE /stock/lots/:id/leftover-dismissal`; `GET /stock/items/:id/consumption-weeks` for the 12-week chart.
- Lots keep the price paid and every discard records its value (`LOT`, `ITEM_LAST` or `NONE`); `GET /stock/waste` returns the month by reason, category and item, and the item detail the last 90 days of waste.

## [6.5.0] - 2026-11-23

### Added

- Stock barcodes (spec 121): look an item up by barcode across your stocks (`GET /stock/barcodes/:code`), with codes normalized (UPC-A matches EAN-13) and unique per owner (`409 BARCODE_IN_USE`, `422 BARCODE_INVALID`).
- Suggestions for a new item from Open Food Facts and an AI provider (`POST /stock/item-suggestions`), with per-user daily limits (`GET /stock/item-suggestions/usage`); without `LLM_API_KEY` only Open Food Facts is used.
- Shopping mode: scanning a code adds the item, a named row from Open Food Facts or a placeholder (`POST /stock/purchases/:id/rows/by-code`); closing creates the item with the code.

## [6.4.0] - 2026-11-23

### Added

- Stock shopping mode (spec 120): markets, purchases of a shopping list with rows checked in the cart (idempotent, offline-friendly), "Não tinha", end/reopen/discard/merge, forgotten-purchase reminders, and a Server-Sent Events stream per list at `GET /stock/shopping-lists/:id/events` (Postgres LISTEN/NOTIFY, `Last-Event-ID` replay).
- Closing a purchase writes the stock entries, one split (or one transaction) in finance, the price history and the list changes in one transaction, with one closer at a time; closed purchases can be edited (prices, total, market, date, source) or deleted.
- Finance splits and transactions created by a purchase are read-only in finance (`SPLIT_FROM_STOCK_PURCHASE`, `TRANSACTION_FROM_STOCK_PURCHASE`) and carry `stockPurchaseId`.

## [6.3.0] - 2026-11-19

### Added

- Split transactions at `/finance/splits` (create, convert a saved transaction, edit, only-paid, delete, dissolve to one part), the system category `SPLIT_ADJUSTMENT` and `splitId`/`lookups.splits` on the transaction lists; pages never cut a split (spec 119).
- Upcoming shows an unpaid split as one item; invoices count a split as one purchase; CSV export/import have the Split group column.

## [6.2.0] - 2026-11-18

### Added

- Shopping lists per owner (personal or family) at `/stock/shopping-lists`: several lists, one default created on demand, archive and reactivate (spec 118).
- Smart rows: items at or below their minimum get an automatic row on their list (`AUTO`, `AUTO_EDITED` when you change it), kept in step by every stock movement; removing one is remembered until the next consumption (spec 118).
- Manual and text-only rows, an estimated total with per-item prices and `GET /stock/shopping-lists/restock-summary` for the Home card (spec 118).
- Items carry `shoppingListId`, `effectiveShoppingListId` and `estimatedUnitPriceCents`; the owner-change preview reports the list (spec 118).

## [6.1.1] - 2026-11-18

### Fixed

- Foreign stock ticker search accepts share-class symbols such as `BRK.B` (fix-1).

## [6.1.0] - 2026-11-18

### Added

- Quick stock movements: movements accept a `gestureId`, an `expiredLots` choice and an `Idempotency-Key`; `+` goes to the latest closed lot (spec 117).
- `POST /stock/movements/undo` and `POST /stock/movements/:gestureId/expiration` undo or re-date a gesture (spec 117).
- `GET /stock/items/frequent`, `GET /stock/locations/:id` and item search without an owner for the quick add (spec 117).
- Items carry a per-item `quickStep`; the list carries `hasExpiredLot` (spec 117).

## [6.0.0] - 2026-11-17

### Changed

- **Breaking:** a stock item no longer has its own quantity or dates: they live in lots, and `GET /stock/items/:id` returns them. Units are now `unit`, `kilogram` and `liter` with up to 3 decimals; every date is `YYYY-MM-DD` (spec 116).

### Added

- Stock lots and an immutable movement history: entry, consume (open lots first), open (splits a lot), discard and adjust, at `POST/GET /stock/items/:id/movements` (spec 116).
- Minimum and ideal quantity with `needsRestock`, expiration warnings per lot (`warnDaysClosed`, `warnDaysOpened`, `openedShelfLifeDays`) and "stock only" items (spec 116).
- Stock categories (tree, optional finance mapping) and locations per owner, with archive, default suggestions and the owner-change preview (spec 116).
- Name suggestions while typing, tolerant to typos (pg*trgm) and to similar words (pgvector embeddings, optional `EMBEDDINGS*\*`); `yarn stock:embeddings:backfill` fills existing items (spec 116).

## [5.1.0] - 2026-11-17

### Added

- Recurring investment income: a series of incomes (every N days, weeks, months or years) with the past ones created as received, this month planned and later ones projected in finance (spec 115).
- Incomes can skip finance: `withFinance: false` keeps them only in investments, and the status is stored on the income (spec 115).
- Edit or delete an income of a series with a scope (only this, this and next, all); selling every unit ends the series by itself (spec 115).

## [5.0.0] - 2026-11-17

### Changed

- **Breaking:** a recurring transaction or transfer repeats every N days, weeks, months or years: `frequency` is now `{ unit: DAY | WEEK | MONTH | YEAR, interval }` (limits 365, 52, 24 and 10) in the recurrence, split, transfer and transaction payloads; the old `WEEKLY | BIWEEKLY | MONTHLY | YEARLY` strings are refused, so older app builds must be updated (spec 114).
- Existing series migrate without changing any date: weekly is every 1 week, biweekly every 2 weeks, monthly every 1 month, yearly every 1 year.

## [4.0.0] - 2026-11-16

### Added

- CDI, Selic and IPCA come from the Central Bank every weekday at 19:00 (SGS series and the Focus expectation) and are stored once for everybody; `GET /investments/market-indexes` and `GET /investments/market-indexes/:index/history` show them with the titles that follow each one, and `POST /investments/market-indexes/refresh` fetches the stale ones (1 per minute) (spec 113).

### Changed

- **Breaking:** "% of CDI" and "IPCA + x" rate entries no longer take `indexRate`; they follow the stored daily CDI and monthly IPCA (the Focus expectation for unpublished months), so the value of existing indexed titles changes to the real index of each day. A redemption the new curve no longer covers is kept and flagged `needsReview` (spec 113).
- `fixedIncome` carries `indexMissing` (no stored index yet: `today` and `atMaturity` are `null`) and `needsReview`; `currentEffectiveRate` follows the latest index (spec 113).

## [3.17.0] - 2026-11-16

### Added

- Asset conversion: `POST /investments/assets/:id/conversions` converts the whole position of an asset into another asset of the same class (existing or created on the spot) at a record date and ratio, with the cost carried over, the fraction left for its auction sale, an optional cash part, and the origin archived with a link; `GET|PATCH|DELETE /investments/conversions/:id` read, fix or undo it, and the middle of a chain is locked (spec 112).
- Asset reads carry `convertedTo` / `convertedFrom`, and conversion operations carry their stored snapshot, ratio and cash part (spec 112).

## [3.16.1] - 2026-11-16

### Fixed

- Asset class follows the ticker on B3: the ticker search tells stocks from FIIs, saving a ticker under the wrong class answers `422 TICKER_CLASS_MISMATCH`, and stocks and FIIs can be swapped after operations (spec 111).

## [3.16.0] - 2026-11-16

### Added

- `GET /api/v1/investments/dashboard`: the investments overview of a period (up to 10 years) in BRL: value, invested and open result, realized result, evolution (day, week or month points), allocation by class with the USD detail, ranking of open positions and income by month (received and planned). One fixed set of queries, whatever the number of assets (spec 110).

## [3.15.0] - 2026-11-11

### Added

- `INVESTMENT_QUOTES_MIN_INTERVAL_MS`: minimum time between two automatic quote runs of the same market (B3, US, USD-BRL). A scheduled run that comes sooner is skipped and logged. Default `0` keeps every scheduled run; `14400000` gives about 4 runs a day. The check is in memory and resets on restart.

## [3.14.0] - 2026-11-11

### Added

- Home investments summary (spec 109): `GET /investments/summary` returns the portfolio value, invested cost and unrealized result in BRL, the income received in the month, the pending suggestions and the next fixed income maturity in one call.
- Listed positions count at the last stored quote (USD at the current rate), calculated fixed income at the estimated net and unlisted assets at their latest manual value; a quote that is old sets `quotes.stale`.
- An owner id the caller cannot read answers `403`.

## [3.13.0] - 2026-11-11

### Added

- Corporate events (spec 108): splits, reverse splits and bonus shares on an asset, by hand or approved from the provider's announcements; quantity and average price are recomputed from the data-com.
- Fractions left by an event leave the position with their share of the cost and wait in `pendingFractions` until the auction cash is recorded as a fraction sale with its realized result.
- `GET /investments/event-suggestions` plus approve and reject, filled by the weekday events job right after the income step.
- Editing or deleting an old operation re-checks every event after it (no position, negative position or a fraction sale that would lose its fraction answer 422).

## [3.12.0] - 2026-11-10

### Added

- Investment income (spec 107): dividends, JCP, yields and interest per asset, each with a linked finance income (planned or received) written in one transaction with the account balance.
- Announced income suggestions from brapi (and Finnhub when the plan allows), stored once per symbol by a weekday job and approved or rejected per asset.
- `GET /investments/assets/:id/income-defaults` with the account, category, quantity and estimated withholding for the form.
- Finance rows managed by an income refuse edit and delete (`422 EXTERNALLY_LOCKED`) and expose `externalLock` and the income link.

## [3.11.1] - 2026-11-10

### Fixed

- Sentry capture (spec 106) no longer breaks the error response when an exception happens outside a controller, and a failing capture never hides the original error.
- Errors that escape every filter (`uncaughtException`, `unhandledRejection`) are reported to Sentry before the process exits.
- In local development the `.env` is loaded before Sentry starts, so `SENTRY_ENABLED` and `SENTRY_DSN` take effect.

## [3.11.0] - 2026-11-10

### Added

- Readable Sentry errors (spec 106): unexpected API errors (5xx, background jobs, startup failures) are sent to Sentry with release, route, user id and the web trace; 4xx never are, and no request body, headers or personal data leave the server.
- New optional variables `SENTRY_DSN`, `SENTRY_ENABLED`, `SENTRY_ENVIRONMENT`, `SENTRY_TRACES_SAMPLE_RATE`; the image build uploads source maps when `SENTRY_AUTH_TOKEN` is provided.
- CORS accepts the `sentry-trace` and `baggage` headers.

## [3.10.0] - 2026-11-10

### Added

- Fixed income calculated from the rate (spec 105): a `FIXED_INCOME` asset can carry terms (product, tax exemption, maturity, liquidity) and a rate history (prefixed, % of CDI, IPCA + x); every contribution is a lot and the API returns gross, estimated IR, IOF and net today and at maturity.
- Redemptions record the real net received, consume lots oldest first and estimate the withheld IR/IOF; a matured title is returned as `maturityPending`.
- Statement adjustments, `POST /investments/fixed-income/simulate` and `POST /investments/assets/:id/fixed-income/redemption-preview`; new routes under `/investments/fixed-income` and `/investments/assets/:id/fixed-income/*`.

## [3.9.0] - 2026-11-10

### Added

- Automatic quotes (spec 104): B3 quotes from brapi and foreign quotes from Finnhub refreshed hourly during trading by a backend job, with one stored close per business day and the USD-BRL rate (brapi, AwesomeAPI fallback).
- `GET /investments/tickers/search`, `POST /investments/quotes/refresh` (1 per user per minute) and `GET /investments/assets/:id/price-history`; assets carry `quote`, `currentPriceSource` and, in USD, the result in BRL split into the asset's move and the dollar's move.
- Ticker validation on asset create/update (`422 TICKER_NOT_FOUND`, `503 QUOTE_SOURCE_UNAVAILABLE`), and `fxRate` on operations.

## [3.8.0] - 2026-11-10

### Added

- Account currency (spec 103): `GET /finance/month`, `GET /finance/transactions` and `GET /finance/accounts/daily-balances` accept an optional `currency` query (`BRL`, `USD`, `EUR`; default `BRL`; unknown value → 400). Rows, card invoices, projections, transfer legs and daily balances only hold data of that currency, and `summary.currency` is the requested one.

## [3.7.0] - 2026-11-09

### Added

- Investments core: assets (stock, FII, foreign stock, fixed income, private) with buy and sell operations, detailed fees, derived position (quantity, average price with fees, realized result), manual valuations and an optional linked finance entry per operation, under `/api/v1/investments/*` (spec 102).
- System categories `INVESTMENT_CONTRIBUTION` and `INVESTMENT_REDEMPTION`: they move the account balance but stay out of income and expense; their rows change only through the operation. `GET /finance/transactions/:id` returns the `investment` link for them.

### Changed

- The dashboard totals SQL now skips every category flagged `exclude_from_totals` (also the stored sides of a transfer, spec 098).
- A family with assets cannot be deleted, and account deletion purges the user's assets.

## [3.6.0] - 2026-11-09

### Added

- Account types: every account has a `type` (`CHECKING`, `SAVINGS`, `BROKERAGE`, `CASH`, `OTHER`, default `CHECKING`), accepted on `POST` and `PATCH /finance/accounts` and returned in every account response; existing accounts become `CHECKING` (spec 101).

## [3.5.0] - 2026-11-09

### Added

- Transfers between accounts: `POST/GET/PATCH/DELETE /finance/transfers` write one out row, one in row and an optional fee row, with an amount in per account currency, a derived exchange rate, one `paid` flag and the system categories `TRANSFER_OUT`, `TRANSFER_IN` and `TRANSFER_FEE` (spec 098).
- Transfer series: `recurrence` on the create body, occurrences materialized with the finance reads, projections for both sides and `scope` (`ONLY_THIS` or `THIS_AND_NEXT`) on edit and delete (spec 098).
- Transaction lists and the month carry `transferId` and `lookups.transfers`, with `counterpartHidden` when only one side is readable; new filter `kind=TRANSFER` (spec 098).
- CSV export has a `Transfer ID` column and the import groups transfer rows into whole transfers (spec 098).

### Changed

- `PATCH` and `DELETE /finance/transactions/:id` on a transfer row answer `422 TRANSFER_ROW_USE_TRANSFER` (spec 098).

## [3.4.0] - 2026-11-05

### Added

- Projected ("Prevista") card purchases: `projected` on `POST /finance/transactions` and `POST /finance/recurrences`, and `POST /finance/transactions/:id/confirm` to make one effective with the real value and date (spec 096).
- Invoices expose `projectedAmount`, `projectedCount` and `projectedTotal`; the cards overview exposes `projectedUsed` and the available limit subtracts it; upcoming items, daily balances and the dashboard use the projected total (spec 096).
- `GET /finance/transactions?projected=true|false`; the CSV export leaves projected rows out (spec 096).

### Changed

- Paying an invoice that still has projected purchases answers `409` with the list to resolve (spec 096).

## [3.3.0] - 2026-11-05

### Added

- A card purchase or an installment plan can be put on the previous, the computed or the next invoice: optional `invoiceMonth` on `POST`/`PATCH /finance/transactions` and `firstInvoiceMonth` on `POST`/`PATCH /finance/installment-plans`. A paid invoice is refused (spec 095).
- Installment rows can be moved to another invoice with the `ONLY_THIS` and `THIS_AND_NEXT` scopes, keeping the invoice totals in step (spec 095).

## [3.2.0] - 2026-11-05

### Added

- Each user can mark one account as their favorite: account responses carry `isFavorite` and `POST`/`PATCH /finance/accounts` accept it. Archiving an account, removing a member from a family or deleting a family clears the affected favorites (spec 094).

## [3.1.9] - 2026-11-05

### Changed

- Finance screens now revalidate unchanged data almost instantly: each owner (you or a family) has a data version that every finance write bumps, and a finance read whose `If-None-Match` still matches is answered with an empty 304 before any work is done. Responses also carry an `X-Data-Version` header. Bodies do not change (spec 092).

## [3.1.8] - 2026-11-04

### Changed

- Card screens (list, invoices, dashboard, daily balances, upcoming and the month view) now read the stored invoice totals instead of adding up the whole card history, so they stay fast as history grows. The credit card overview also skips old, fully paid invoices when it walks the invoice chain. Responses do not change (spec 091).

## [3.1.7] - 2026-11-04

### Changed

- Card invoice totals are now also stored per card and invoice month and kept up to date by every card purchase, credit, installment, recurrence and import, ready for faster card screens. Nothing reads them yet and responses do not change (spec 090).

## [3.1.6] - 2026-11-04

### Changed

- Editing a long recurring series onto another card, changing a card's closing day and undoing an installment prepayment now update their rows in one step instead of one by one, so they finish faster. Creating a long series with many paid occurrences also touches the account balance once. Responses do not change (spec 086).

## [3.1.5] - 2026-11-04

### Changed

- Creating, editing and deleting a transaction holds its database locks for fewer steps, so quick consecutive saves wait less on each other. Responses do not change (spec 085).

## [3.1.4] - 2026-11-04

### Changed

- Transaction and card invoice search (`q`) now runs in the database, so results and pages stay fast over long periods. Search rules and responses do not change (spec 084).

## [3.1.3] - 2026-11-04

### Changed

- Dashboard, lists, card invoices and CSV export do less repeated work inside one request: card invoices, categories, accounts, cards and families are computed or read once and reused. Responses do not change (spec 083).

## [3.1.2] - 2026-11-04

### Changed

- `GET /finance/upcoming` is faster: unpaid rows are read without their relations, invoice purchases are counted in the database, projection cards are loaded once, and a new partial index serves the unpaid read. The response does not change (spec 082).

## [3.1.1] - 2026-11-04

### Changed

- Finance reads skip the recurrence materialization check for 60 s per owner and concurrent reads share one run; recurrence writes reset it. New optional `FINANCE_MATERIALIZATION_GATE_TTL_MS` (`0` turns it off) (spec 081).

## [3.1.0] - 2026-11-04

### Added

- `GET /finance/month?month=YYYY-MM`: the rows, invoices, daily balances, projections and the month summary (`income`, `expense`, `toPay`, `toReceive`, `projectedIncome`, `projectedExpense`) of a month in one call, with the filters of spec 045 (spec 080).

## [3.0.0] - 2026-11-04

### Changed

- **Breaking:** `GET /finance/transactions` answers `{ items, nextCursor, lookups }`; `GET /finance/transactions/:id`, `POST` and `PATCH` answer `{ item, lookups }`. Rows carry ids only (`tagIds`, no nested `category`/`account`/`creditCard`/`tags`), omit null fields and have no `createdAt`/`updatedAt`; `lookups` has each referenced category, account, card and tag once (spec 079). Recurrence endpoints keep the previous row shape.

## [2.1.0] - 2026-11-03

### Added

- `GET /api/v1/finance/transactions/:id` returns one transaction (card `paid` resolved, 404 when it is missing or not readable) (spec 077).

## [2.0.0] - 2026-11-03

### Changed

- **Breaking:** `GET /api/v1/finance/transactions` requires a period (`from` + `to`, or `source=CARD` with `invoiceMonth`) and returns `{ items, nextCursor }` keyset pages (`limit` default 200, max 500, `cursor`) (spec 078).
- Transactions `created_at` keeps milliseconds; a partial index serves the account list and two redundant indexes are dropped (spec 078).

## [1.4.0] - 2026-11-03

### Added

- `GET /api/v1/user/me` also returns the user's families (`families: [{ id, name, status }]`, same order as `GET /families`), so the app resolves its owners with one call (spec 074).

## [1.3.6] - 2026-11-03

### Changed

- JSON responses of 1 KB or more are compressed (gzip, or brotli when the client accepts it); the proxy must not compress the API again (spec 072).
- Authenticated `GET` responses carry `Cache-Control: private, no-cache` (revalidated through the ETag, never stored by shared caches) (spec 072).
- CORS preflights are cached for a day (`Access-Control-Max-Age: 86400`), so browsers send one `OPTIONS` per route per day (spec 072).

## [1.3.5] - 2026-11-03

### Changed

- Bounded transaction reads (one transaction, a period, an invoice, card purchases) pin the joined relation strategy (Prisma `relationJoins` preview) so they stay one query whatever Prisma's default is (spec 071).
- Transaction lists, the CSV export and card purchases end their sort with `id`: rows with the same date and creation time now keep a fixed order (it may change once for existing ties) (spec 071).

## [1.3.4] - 2026-11-03

### Changed

- Card invoices build their chain once per card (`invoiceBuilderFor`) in the card list, invoice ranges, dashboard rows and daily balances (spec 070).
- Cards are loaded with one query (`findCreditCardsByIds`) and materialization reads due recurrences as scalars, so every finance read runs fewer queries (spec 070).

## [1.3.3] - 2026-11-02

### Added

- `DB_POOL_MAX`, `DB_POOL_IDLE_TIMEOUT_MS`, `DB_POOL_CONNECTION_TIMEOUT_MS` and `DB_STATEMENT_TIMEOUT_MS` configure the database pool (default max 20 instead of 10) (spec 069).
- The perf check records the pool waiting count of the concurrency scenario (`maxPoolWaiting`).

### Changed

- Transaction writes read the account (or card) and the category in parallel.

## [1.3.2] - 2026-11-02

### Added

- `yarn perf:check`: p50 time, response size, concurrency and `EXPLAIN` checks per module against a locally compiled API, also run by `yarn perf` (spec 066).

### Changed

- The opt-in query counter now also records bind values.
- The perf run gate accepts a remote staging database only when `PERF_DB_HOST_ALLOW` equals `DB_HOST`.

## [1.3.1] - 2026-11-02

### Added

- Opt-in SQL statement counter (`PERF_COUNT_QUERIES=1`) and `yarn perf` query-count budgets per route and module, with a route coverage test (spec 065).

### Changed

- The app setup (CORS, body limit, versioning, prefix, swagger) moved to `configureApp`, shared by `main.ts` and the perf runner; `pg` is now a direct dependency.

## [1.3.0] - 2026-10-31

### Added

- `GET /api/v1/finance/upcoming`: the overdue items (no limit) and the next days' items (default 7 days, 5 items) of unpaid account transactions, open card invoices (one item per card and month) and recurrence projections, for the app home (spec 062).

## [1.2.0] - 2026-10-30

### Added

- Optional `notes` (up to 1000 characters) on transactions, installment plans and recurring series; installments and occurrences copy the plan or series note, and system rows never have notes (spec 059).
- The `q` search of transactions, card invoices, recurrence projections and the dashboard also matches the notes, the category name (and its ancestors) and the amount (spec 059).
- The transactions CSV has a last `Notes`/`Notas` column on export and an optional `notes` field per imported row (spec 059).

## [1.1.0] - 2026-10-30

### Added

- `PATCH /api/v1/finance/categories/:id/appearance` applies icon and color to a category and its descendants in one transaction (spec 058).
- `GET /api/v1/finance/category-icons` searches a curated icon catalog in Portuguese and English, without accents, by prefix, with a typo fallback (spec 058).

## [1.0.0] - 2026-10-30

### Added

- Baseline: first versioned release.
- `GET /api/v1/version` exposes the API version and the latest released versions (spec 056).
