# Domain layer (`src/modules/<m>/domain`, `src/shared/domain`)

Pure TypeScript. No Nest, Prisma or npm imports.

## Entities

Plain classes with a constructor taking one params interface; fields **sorted alphabetically** (perfectionist). Default export.

```ts
`TagEntity` (spec 043: `name`, `owner/ownerId`, `allScopes`, `creatorId`, `scopes`, `usageCount`; `TagRef = { id, name }` on `TransactionEntity.tags` / `RecurrenceEntity.tags` / `ProjectedOccurrence.tags`; helpers in `TagScope`).

interface ICategoryEntity { id: string; name: string; ... }
class CategoryEntity {
  id: string;
  name: string;
  constructor(params: ICategoryEntity) { this.id = params.id; this.name = params.name; }
}
export default CategoryEntity;
```

- Enums live next to the entity and are exported by name (`TransactionType`, `OwnerType`).
- Optional fields are `field?: T` and placed under an `// Optional fields` comment in mappers/fixtures.
- Layout: single file (`UserEntity.ts`) or directory (`CategoryEntity/index.ts`). Existing modules use the directory form; mirror the module you're in.
- Each entity has `index.test.ts`, `index.mocks.ts` and `entity/mocks/<Name>Entity.fixture.ts` (see `testing.md`).
- Ids are UUID strings (generated via `@shared/infra/uuid`). Money is currently a string (`TransactionEntity.value`), dates are ISO strings — keep consistent with the frontend contract (`integration.md`).

## Shared domain

- `OwnerEntity` / `OwnerType` (`USER` | `FAMILY`) — ownership model for finance/stock data, mirrors the frontend's `owner` + `owner_id` concept.
- `ValidationError extends BadRequestException` (`details: {code, field, message}[]`), thrown by `validate()`.

## Repository interfaces

`domain/repository/I<Name>Repository.ts` as a `type` with method signatures; exported through `index.ts`. Return entities (or `{ id }` for create), `undefined` for "not found" lookups, and take entities/param interfaces in. Methods sorted alphabetically.

```ts
export type IUserRepository = {
  createUser(params: UserEntity): Promise<{ id: string }>;
  getUserById(id: string): Promise<undefined | UserEntity>;
};
```

Existing contracts that still need an implementation: `FamilyMemberRepository` (`IFamilyRepository`, `IStockRepository` are implemented) (these use a non-`I` prefixed name; **new repositories use the `I` prefix** per `.github/copilot-instructions.md`).

## Errors

Not-found / conflict / auth errors are thrown from **use cases** as Nest HTTP exceptions (`NotFoundException`, `UnauthorizedException`, `ConflictException`…); the global `AllExceptionsFilter` maps them. Don't return error objects. Never leak internals in messages.

## Owner access input (finance)

Finance use cases take `accessibleOwners: OwnerAccess[]` (`{ owner, ownerId }`) resolved by the API service from the family module, instead of calling other modules.

Stock uses `IStockRepository` with owner-scoped methods (`findByOwners`, `existsByOwner`) and a module-local `OwnerAccess` (modules never import each other; the API service resolves the accessible owners).

## Recurring transactions (spec 034)

`RecurrenceEntity` (series template + schedule, `occurrenceCount`), `ProjectedOccurrence` (computed, never stored), `IFinanceRecurrenceRepository`. The pure domain service `RecurrenceSchedule` holds the rules: `occurrenceDate(rule, k)` (always from the start date; month-end clamping, 29 Feb), `occurrencesBetween`, `upcomingOccurrences`, `countUntil`/`totalOccurrences`, `planMaterialization` (what a series needs up to a horizon and where it ends up) and `toOccurrenceRows` (card invoice by the closing rule, moved past invoices with a payment record via `firstUnpaidInvoiceMonth`). `TransactionEntity` gains `recurrenceId`, `occurrenceNumber`, `occurrenceCount`, `recurrenceFrequency`. Use cases: `Create/Get/GetRecurrences/Update/Split/Delete` `Recurrence`, `MaterializeRecurrences` (on read, idempotent: the datasource locks the series row and `materialize` is a no-op when `last_generated_number` moved), `MaterializeOccurrence` (projected → real), `DeleteOccurrence`, `GetProjections`, `EndRecurrencesBySource` (archiving ends the series). `MaterializeRecurrences` reads `findDue` as scalar-only `DueRecurrence` (spec 070) and loads the cards of all due series with one `findCreditCardsByIds`.

`InvoiceCalculator` (spec 070): `invoiceBuilderFor(card, totals, payments, today)` returns `(month) => Invoice` and memoizes the chain once per card; use it whenever several months of one card are built (`ResolveCardRowsPaid`, `FindInvoicesInRange`, `GetDashboardRows`, `GetDailyBalances`, `calculateInvoices`). `buildInvoiceFor` stays for a single month. Datasource `apply` is the one transaction behind update/split (move rows to a new series, replace rows on a frequency change, delete after a shorter end date); `removeFrom` is the one behind the delete scopes (paid rows 409, locked card rows detached or refused).

Chain start rule (spec 091): `trimSettledPrefix(totals, payments, beforeMonth)` drops the leading months of a card's totals that all have a payment record and lie before `beforeMonth`. A paid month has carry-out 0, is not unpaid and adds nothing to `used`, so the chain from the remaining months equals the full chain for every month from `beforeMonth` on (a 200-fixture equivalence test proves it, including negative carries and early payments). `ComputeCardInvoices` accepts an optional `fromMonth` and trims only then; callers that read old or arbitrary months (range search, dashboard, daily balances) omit it, the cards overview passes 3 months before today (its recent-paid window).

`DailyBalance` (spec 035, `domain/service/DailyBalance`): pure `buildDailyBalances({ accounts (opening), paid, pending, cardsDue, month, today })` returning one `DayBalance` per day. Paid rows count on their date; pending items (unpaid rows, projections, linked invoices) count from `max(date, today)` and never on days before `today`. `GetDailyBalancesUseCase` feeds it from `findPaidSumsFrom`/`findUnpaidSumsUntil`, the 034 projections and `ComputeCardInvoicesUseCase`.

## Category scopes (spec 038)

`CategoryEntity` has `allScopes`, `creatorId?` and `scopes: OwnerAccess[]` (a single-scope category has exactly its owner). An ALL category keeps `owner/ownerId` = the creator's Personal scope. Never compare `owner/ownerId` of a category directly: use `isVisibleTo`, `belongsToOwner`, `sameScopes`, `visibleScopes` and `categoryScopeKind` from `@finance/domain/entity/CategoryScope`.

Spec 041: `CategoryEntity.status` (`AccountStatus`, default `ACTIVE`). Archiving applies to the whole subtree; `EnsureTransactionConsistencyUseCase` takes `blockArchivedCategory` (true on create, and on updates that change the category) and `GetCategoryArchiveBlockersUseCase` lists the recurrences and running installment plans that block an archive.

**Archived families (spec 042).** `FamilyEntity.status` (`FamilyStatus`). `OwnerAccess.archived?` (finance and stock) is filled once per request by `FinanceAccessService`/`StockService` from `GetUserFamilyAccessUseCase`; `narrowOwners` without an explicit owner skips archived families; write use cases call `ensureOwnerWritable(accessibleOwners, target)` (`application/service/OwnerWritable`, 422 `ARCHIVED_FAMILY_MESSAGE`); family flows use `ensureFamilyWritable`. Blockers: `GetFamilyArchiveBlockersUseCase` (finance) + `GetFamilyPendingInvitesUseCase` (family) aggregated by `FamilyService`.

## Fixed income (spec 105)

Pure services in `investment/domain/service`: `BusinessDayCalendar` (`businessDays(from, to)` over `[from, to)`, Monday to Friday minus national holidays computed from Easter, per-year cache), `FixedIncomeRate` (`effectiveRateOf`: PREFIXED, CDI_PERCENT, IPCA_PLUS), `FixedIncomeTaxes` (`iofRate`, `irRate`, `lotTaxes`) and `FixedIncomeCalculator` (`calculateTitle`, `projectAtMaturity`: lots, rate periods, statement adjustments, FIFO redemptions, `error` when a partial no longer fits). Compounding uses `Number` math and rounds half up to cents at the end of each lot. Entities: `FixedIncomeEntity` (`FixedIncomeTermsEntity`, `FixedIncomeRateEntity`, `FixedIncomeAdjustmentEntity`); error `FixedIncomeRedemptionTooLargeError`; `OperationEntity` gains `redemptionKind`/`netAmount`.

## Corporate events (spec 108)

Pure services in `investment/domain/service`: `CorporateEventMath` (`applySplit`, `applyBonus`, `unitStepOf`, `fractionUnitPrice`: exact `Decimal8`/bigint math; raw quantity floored to 8 places, then to the unit step: whole units for `BR_STOCK`/`BR_REIT`, 8 places otherwise; the fraction leaves with `round_half_up(cost x fraction / raw)`; a bonus adds `round_half_up(raw x unitCost x 100)` cents and takes the fraction's share out) and `CorporateEventSuggestionMatcher` (`matchEventSuggestions`: data-com before today, on or after the first buy, at most 12 months old, position > 0, no suggestion in any state, no same-type event operation within 3 days). `PositionCalculator` takes `{ step }` and the optional `event` / `fractionOfOperationId` of a `PositionOperation`: same-day order is BUY/SELL, then events, then fraction sales; it returns `perEvent`, `pendingFractions` and `noPositionAt` besides `negativeAt`; a fraction sale leaves quantity and cost alone (`costRemoved` = the event's `fractionCost`). `OperationEntity` gains `event`, `fractionOfOperationId`, `eventSuggestionId` (an event's quantity and money fields are zero in the entity, null in the database). Errors: `NoPositionError`, `FractionSaleBreaksError` (422 through `toPositionException`). Entities `CorporateEventEntity`, `EventSuggestionEntity`; repository `ICorporateEventRepository`.

## Asset conversion (spec 112)

- `InvestmentOperationType` gains `CONVERSION_OUT`/`CONVERSION_IN` (`isConversionType`); `OperationEntity` gains `conversionId`, `conversionCost` (`costOut`/`costIn`), `cashCost`, `fractionQuantity`, `fractionCost`; `ConversionEntity`/`ConversionDetail` (tickers of both sides, `locked`).
- `ConversionMath.computeConversion` (pure): `raw = quantityOut × ratioTo / ratioFrom`, `quantityIn` floored to the unit step, `fractionCost = round_half_up(costIn × fraction / raw)`, `cashCost = round_half_up(costOut × cash / (cash + raw × reference × 100))`, `realizedOut = cash − cashCost`.
- `PositionCalculator`: conversions sort with the events (group 1); the OUT takes the running quantity/cost (and books the cash result), the IN adds `quantityIn` and `costIn − fractionCost` and lists the fraction in `pendingFractions` (its fraction sale realizes against `fractionCost`).
- `ConversionRules`: `checkAssetPair` (same class and currency, no fixed income), `operationsAfter` (FR 5). Errors: `ConversionLaterOperationsError`.

## Market indexes (spec 113)

- Enums `MarketIndexSeries` (`CDI_DAILY`, `CDI_ANNUAL`, `SELIC_DAILY`, `SELIC_TARGET`, `IPCA_MONTHLY`, `IPCA_12M`, `IPCA_EXPECTED_12M`) and `MarketIndex` (`CDI|SELIC|IPCA`); `MarketIndexEntity` (fetch status, follower, point, fx pair), `IMarketIndexRepository`.
- `IndexSeries` (pure): `IndexSeriesData` (`cdiDaily`, `ipcaMonthly`, `ipcaExpected`, ascending), `cdiGrowth` (product over the business days of `1 + CDI_DAILY × percent`, a missing day carries the previous value, days before the first stored value count as 1), `ipcaPlusGrowth` (per month `(1 + IPCA_m)^(n/du_m)`, the Focus monthly equivalent for unpublished months, then `(1 + spread)^(n/252)`), `currentCdiEffective`/`currentIpcaEffective`, `hasIndexFor`.
- `FixedIncomeCalculator`: `CalcRate` gains `mode/cdiPercent/spread` and `CalcInput.indexes`; an indexed period uses the series when they exist, else the stored `effectiveRate` snapshot (first deploy, before the first backfill). `effectiveRateOf(input, indexes?)` is only the snapshot/display rate of an entry (`0` without series).
- `MarketIndexRules` (pure): `isInRange` (FR 2 limits), `isStale` (4 business days daily series, 10 for the Focus, 45 days after the end of the reference month for the monthly IPCA), `sourceOf`.

Spec 114: a series rule is `frequency: { unit: RecurrenceUnit (DAY|WEEK|MONTH|YEAR), interval }` (`RecurrenceFrequency` type in `domain/service/RecurrenceInterval`, with `RECURRENCE_INTERVAL_LIMITS` 365/52/24/10 and `isIntervalAllowed`); `RecurrenceSchedule.occurrenceDate` steps `interval * (k-1)` units from the start date (month-end and 29 Feb clamps unchanged). `assertFrequencyAllowed` (application service) answers 422 `Interval must be between 1 and {max} for {unit}`; the DB CHECK is the last guard.

## Income series (spec 115)

Pure services in `investment/domain/service`: `IncomeSeriesSchedule` (occurrence dates mirrored from finance's `RecurrenceSchedule`, ex-dates, `occurrencesBetween`, `MAX_OCCURRENCES_PER_CREATE = 600`, interval limits) and `IncomeSeriesPositions` (`planOccurrences`: quantity and net per occurrence from the position at its ex-date, the first zero position ends the series); `IncomeSuggestionMatcher` takes the active series and skips events within 3 days of one of their occurrences. `IncomeSeriesEntity`, `IIncomeSeriesRepository`, enums `IncomeSeriesEndReason`/`IncomeSeriesUnit`. Finance defines the port `IExternalProjectionSource` (`materialize`, `findProjections`, token `IExternalProjectionSource`) implemented by `src/api/finance/v1/investment-projection.source.ts`.

Splits (spec 119): `SplitEntity` (header + `parts: TransactionEntity[]`, derived `total`/`type`), pure `SplitRules` (`assertParts` 2-50 parts, `assertTotal`, `netOf`), `SPLIT_ADJUSTMENT` seeded id `...0b`; only that part may be negative.

Spec 123 services (`domain/service`): `ConsumptionForecast` (`computeForecast`, `buildWindowDays`, `forecastQuantity`, `projectedOnTrip`, `leftoverFor`, `pickLeftover`, `wasteRatio`, `weeklyConsumption`), `NextTrip` (`nextTripDate`, `suggestedInterval`), `LotPrice` (`averageLotPrice`, `discardValue`), `WasteSummary` (`summarizeWaste`), `WasteReport` (`buildWasteReport`), `Today` (`todayUtc`).

**Market data (spec 132):** pure `SourceChains` (`chainFor`, `allChains`, `kindsServedBy`), `QuotaRule` (`isQuotaOpen`, `quotaState`: jobs stop at limit x share / 100, users at the limit) and `EventSourcePriority` (`priorityOf`, `mayOverwrite`, `eventKey` = `{market}:{ticker}:{type}:{date}`; B3 market `b3 > brapi > yahoo`, US `finnhub > yahoo`); enums `MarketDataProvider`/`MarketDataKind`; `QuoteSource.YAHOO`.

## Stock brands (spec 133)

- `BrandEntity` (`name`, `description`, `isDefault`, `barcodes`, `estimatedUnitPriceCents`, `archivedAt`, `quantity` from the loaded lots); `StockEntity.brands` replaces `brand`/`barcode`/`estimatedUnitPriceCents`; `StockLotEntity.brandId` is required, `StockMovementEntity.brandId` optional.
- Pure services: `BrandRules` (`brandLabel`, `shouldHideBrands`, `canRemoveBrand`, `hasDuplicateBrand`, `preselectBrand`), `BrandPrices` (`pickBrandPrices` with the 90-day cheapest flag, `estimateUnitPrice` FR 17), `NextLot`, `GroupSuggestion` (`groupSimilar`, `suggestName`), `LotAllocation.findEntryLot(lots, expiration, brandId)`.
- Repositories: `IStockBrandRepository` (new), `IStockRepository.findByBarcode`, `MovementPlanner(item, createdBrandId)`, `NewBrandParams`, `StockFilter.q`.

## Investment allocation services (spec 139)

`AllocationView` (`buildAllocationView`: reference total of the classes with a target, `outsideCents`, status with 100 bp tolerance, `effectiveScore` = score or 5, ideal weight = score ÷ class score sum) and `ContributionPlanner` (`planContribution`: class gap = ideal on `After = reference + amount` minus value, asset gap by score weight, block clamped to [M, R] and rounded half up to R$ 100, last block or a rest below M takes everything, score 0 never picked, `FIXED_INCOME`/`PRIVATE` are `CLASS` blocks) are pure, in `investment/domain/service`. `IAllocationRepository` (`findTargets`, `replaceTargets`, `findSettings`, `upsertSettings`, `deleteByOwner`).

## Investment review services (spec 141)

`ReviewSchedule` (pure, dates `YYYY-MM-DD`, seeded `makeRandom`): `windowDays` (calendar months, end of month clamped), `dailyCapacity` (`ceil(N/W)`), `initialSpread` (shuffle, slot `R/N` with jitter, collisions move to the nearest free day), `respread` (keeps the relative order, fixed dates block their days), `nextAfterReview` (free day in `[t + ceil(0.85 W), t + W]`, else the latest free day before it, else the least busy day of the range; never after `t + W`), `postpone` (first free day on or after `max(today, date) + 7`), `placeInLargestGap` (middle of the longest free run, earliest on a tie). `ReviewDue`: `daysUntilDue`, `pickFeatured` (oldest `coalesce(last review, agenda entry)`), `buildQueue`, `countAgenda`. `ReviewNotes` copies the 059 note rules. `ReviewAgendaSync.reconcile(owner, today)` (application) keeps the agenda in step after asset create/update and conversion writes (idempotent, one read while reviews are off).

## Fundamental matrix services (spec 142)

`computeMatrix(answers)` (spec 170 rule: symmetric, starts at 50, each question weighs its group weight / the questions of the group, score = `round(50 + 50 * (sum YES weight - sum NO weight) / sum of the weights of the weighted groups)`, UNKNOWN and blank neutral, `null` without a weighted group, 50 with nothing answered; a NO in an `ELIMINATORY` group sets `failed`, score 0 and `wouldBeScore` (the formula value); per-group `yes/no/unknown/answered/blank`, where `blank` = UNKNOWN + empty), `buildGrid(reviews, baseline, answers, filters)` (columns newest first, rows by the latest snapshot position, `ABSENT`, `changed` against the previous review that has the question, `previousTexts`, `changedOnly`/`groupId`), `prefill`, `AnalysisGroupRules` (limits, error codes, `uniqueName` with the locale suffix, class/default helpers), `getTemplate(locale, keys)` (7 keyed groups, 44 questions, en-US and pt-BR). Entities in `AnalysisEntity`; `IAnalysisRepository` in `domain/repository`.

## Travel services (spec 143)

`suggestTripStatus` (PLANNING between its dates -> IN_PROGRESS, PLANNING or IN_PROGRESS after its end -> DONE, else none), `TripRules` (`checkTripDates` 2000-01-01..2100-12-31 and 366 days, `checkTravelers`, `reconcileTravelers`, `guestNameKey`, the list cursor), `CountryCodes` (249 ISO codes), enum `TRIP_CURRENCIES` (`USD|EUR`, pinned against the finance list).

## Trip links (spec 144)

Pure services in `finance/domain/service`: `TripTotals` (`computeTripTotals`: per currency spent = expenses - incomes, transfer out/in outside, fee and split adjustment in, projected rows and extra amounts in `planned`, BRL then the trip currency first), `TripLinkRules` (`isOwnerLinkable`, `linkRefusal` in the order of rule 5, `canUnlinkRow`, `canReadRow`), `TripExpenseItems` (`buildTripExpenseItems`: a split and a transfer are one item, `pageTripExpenseItems` keyset `date|id`). Entity file `TripLink` (group types, refusals, scopes, `TripRow`). `TransactionEntity` and `RecurrenceEntity` carry `tripId`; `TransactionEntity.tripName` only on the export read.

## Local currency (spec 145)

Pure finance services: `CurrencyMinorUnits` (`minorUnitDigits`/`minorUnitFactor`/`toMinorUnits`/`fromMinorUnits`, JPY and CLP have 0 digits), `LocalAmount` (`computeValue` = round half up of amount × rate on scaled BigInt, `isValidFxRate` (0, 100000] with up to 6 decimals, `effectiveRate`, `difference`, `FX_RATE_SOURCES`), `TripTotals` gains `computeApproxTotals`/`fxNeedsOf` (BRL rows by value, other currencies by the row's own rate or the stored rate of their day, rows without rate counted in `approxMissing`, estimated rows in `estimatedBrl`/`estimatedCount`). `TransactionEntity` carries `amountEstimated` and `local`; travel's pure `TravelMode` (`travelModeOf`, `isMemberTraveler`) computes `{ available, enabled }`.

## Trip budget (spec 146)

`TripBudgetEntity { tripId, otherAmount, lines, updatedAt }`, `TripBudgetState`, `BudgetCategoryRefusal`, pure `TripBudgetRules.checkBudget` and `TripBudgetProgress.computeBudgetProgress` (`BudgetRowSum` in BRL cents + parent map in, `BudgetProgress` out; `lineCategoryOf` is the matching rule the API reuses for the expense filter). Finance adds `TripBudgetRowSum`/`TripBudgetRows` to `TripLink`.

## Trip day panel (spec 147)

Pure services in `travel/domain/service`: `TripDayWindow` (`dayWindowOf`, `tripDaysOf`: availability, day number, days left) and `TripDailyAllowance` (`computeDailyAllowance`, `perDayOf`: daily base = daily amounts − spent on days other than today − planned, allowance = floor(base ÷ days left), state from exact cents). Enums `TripDayState`, `TripDayReason`. `TripBudgetLineEntity.inDaily`, `TripBudgetEntity.otherInDaily`.

## Trip report and comparison (spec 148)

Travel pure services: `TripReport` (`buildTripReport`: summary, phases, by-day, currencies with the average rate, payers, root categories; `phaseOf`, `addDays`, `daysBetween`), `TripComparison` (`categoryKey` = lower(unaccent(trim)), `defaultSelection`, `markExtremes`, `buildCategoryRows`) and the enum `TripPhase`. Finance: `TripDetailRow` (effective row in BRL with original amount and payer), `FindTripRowsInput.phase`.

## Trip places (spec 149)

Entities `TripPlaceEntity` (`cost`/`visit` null when absent), `VisitedPlaceEntity`, `TripPlaceCategoryEntity`; `TripDestinationEntity` gains `id`. Pure services: `PlaceCategoryPresets` (7 suggested categories, 058 icons `food art flower shopping tour glass-cocktail beach`, `presetLanguage`), `PlaceNameKey` (trim, lower, no accents), `PlaceRules` (`isMapsUrlValid`, `isCostCurrencyAllowed`, `visitRefused`), `PlaceOrder`, `PlaceEstimate` (Must + Want, not visited once any is, half-up conversion, `missing` per currency), `VisitedPlaceCursor`.

## Trip itinerary (spec 150)

Entities `TripItineraryItemEntity` (+ `TripItineraryItemWrite`) and `TripItineraryDayEntity`; repository `ITripItineraryRepository` (`withTripLock`, `setOrder`, `saveItem`, `upsertDay`...). Pure services in `travel/domain/service`: `ItineraryOrder` (`placeByTime`, `insertAt`, `reorder`, `moveTo`), `ItineraryRules` (times, kinds, day in range, limits 40/600), `ItineraryDays` (dates of the trip, `shiftDelta`, `outsideGroups`), `ItinerarySchedule` (`toSchedulePlaceIds`, `scheduledOn`).

## Booking attachments (spec 152)

`TripBookingAttachmentEntity`, `ITripBookingAttachmentRepository` (`withUploadLock`, `bytesByOwner`, `countByBookings`, `findExistingStorageKeys`, ...) and the pure `AttachmentRules` (`normalizeName`, `initialName`, `buildKeys`, `quotaState`, `wouldExceedQuota`, `exceedsBookingLimit`, `contentTypeFor`) and `AttachmentOrder` (`isCompleteOrder`). `DeletedFiles` carries the storage keys of rows that went with a booking or trip.

## Calendar export (spec 153)

`TripCalendarFeedEntity`/`ITripCalendarFeedRepository` (`findByTripAndUser`, `findById`, `create`, `update`, `rotate`, `delete`, `touchFetched(id, now, olderThan)`); pure services `TripCalendarEvents` (`buildTripCalendarEvents`, `countTripCalendarEvents`, `buildBookingCalendarEvents`: events by booking type, floating times, one all-day event per itinerary day without times, the trip event, a cancelled trip keeps only its `CANCELLED` event, never amounts or payments), `TripCalendarLabels` (pt-BR / en-US labels and `formatCalendarDay`) and `MapsUrl` (`mapsUrlForPlace`, twin of the app's `buildMapsUrl`). `updatedAt?` on `TripBookingEntity` and `TripItineraryItemEntity` feeds `LAST-MODIFIED`. Use cases: `Get|Create|Update|Rotate|Delete TripCalendarFeedUseCase`, `ResolveTripCalendarFeedUseCase` (token to feed, any failure is 404), `RecordTripCalendarFetchUseCase` (at most every 10 minutes), `BuildTripCalendarUseCase`, `BuildBookingCalendarUseCase`.

## Home card (spec 154)

Pure services in `travel/domain/service`: `TripHomeMoment` (`momentOf` for `IN_PROGRESS` inside dates = DURING, past the end = AFTER unless dismissed, `DONE` up to 7 days after the end = AFTER unless dismissed, `PLANNING` with `endDate >= today` = BEFORE; `rankHomeTrips` orders DURING by start, AFTER by latest end, only the nearest PLANNING competes, two cards + `moreCount`; `placementOf`) and `TripHomeLines` (`buildHomeLines`: bookings, budget prompt, itinerary, places, each only with something to show; a later spec adds a `TripHomeLineKind` here). Use cases `FindHomeTripsUseCase` (light `findHomeCandidates` rows, then ONE `findByIds` for the shown cards) and `SetHomeDismissalUseCase`.

## Preparation checklist (spec 155)

Entities `TripChecklistItemEntity` (`titleKey`, `daysBefore`, `travelerId`, `doneAt/doneBy`), `TripChecklistTemplateEntity`; repositories `ITripChecklistRepository` (`withTripLock`, `createMany`, `setDone`, `countsForTrips`), `ITripChecklistTemplateRepository`. Pure services in `travel/domain/service`: `TripChecklistDue` (`computeDue`: deadline = `startDate - daysBefore`, states LATE/DUE_SOON(≤ today+7)/ON_TIME/NO_DEADLINE/DONE; `compareChecklistItems` FR 7 order), `TripChecklistPresets` (INTERNATIONAL/DOMESTIC/HOME in `pt-BR` and `en-US`, `suggestPreset`), `ChecklistTitleKey`, `ChecklistApply` (`expandApply`: per-traveler expansion, duplicate = same titleKey + group + responsible, limit 200 → `ChecklistLimitError`), `ChecklistTemplateFromTrip` (merge per traveler), `ChecklistSummary` (counts, `nextDue`, 5-item preview), and `TripHomeLines` (CHECKLIST line first, at most four lines).

## Packing list (spec 156)

Entities `TripPackingItemEntity` (`nameKey`, `categoryKey`, quantity mode/fields, `travelerId`, `toBuy`, `packedAt/packedBy`), `TripPackingTemplateEntity`; repositories `ITripPackingRepository` (`withTripLock`, `createMany`, `setPacked`, `unpack(scope)`, `renameCategory`, `countCategories`), `ITripPackingTemplateRepository`. Pure services in `travel/domain/service`: `PackingCategoryPresets` (ten presets with color and 058 icon), `PackingCategoryStyle` (preset style/order, grey free categories after them), `PackingQuantity` (`effectiveQuantity`, `tripDays`, `isQuantityValid`), `PackingPresets` (`BASIC`, 48 generic items, both locales), `PackingApply` (`expandPackingApply`, `expandPackingItem`, `PackingLimitError`; duplicate key = `nameKey|categoryKey|travelerId`), `PackingTemplateFromTrip` (same item of several travelers becomes `perTraveler`), `PackingSummary` (counts, category cards, item order). `checklistTitleKey` (155) builds every key. Limits: `MAX_PACKING_ITEMS` 300, `MAX_PACKING_TEMPLATES` 50, `MAX_PACKING_TEMPLATE_ITEMS` 200.

## Travel push reminders (spec 157)

Pure services: `TripReminderPlan` (`plannedReminders`, `summaryEvents`: the FR 5 table), `TripPreparationNotices` (`pendingChecklist`, `checklistByRecipient`, `checklistLine`, `bookingPreparation`), `TripStatusNotices` (`statusNotice`), `TripNoticeItems` (`summaryItemsOf`, `reminderCandidatesOf`), `TripBudgetNotice` (`nextBudgetNotice`); notification `NotificationClock.localToInstant` (DST gap moves forward, overlap takes the earlier instant) and `anticipatedFireAt` (5 minutes before the quiet window), `TravelNoticeCopy` (push/summary texts pt-BR + en-US, no amounts, no code) and `composeReminder` in `SummaryComposer`. Entities: `TripNoticeEntity` (`NoticeTrip`, `NoticeBooking`, `NoticeChecklistItem`, `BudgetNoticeState`), repository `ITripNoticeRepository`.

## Travel weather (spec 158)

Pure services in `travel/domain/service`: `WeatherCondition` (`conditionFromWmo`), `WeatherKeys` (`locationKey`, `geocodeKey`, `normalsRange`, `localDateIn`), `ClimateNormals` (`buildClimateNormals`, 366 entries, ±3 days, 29 Feb folds into 28 Feb), `TripWeatherDays` (`weatherDatesOf` ≤ 90 days, `dayKindOf` forecast ≤ today+15, `cityFor`, `cityModeOf`, `forecastFromOf`), `WeatherSummary` (`summarizeDays`, `rainChanceLabel`, `periodsOf`). Entities in `TripWeatherEntity`; port `IWeatherProvider` (+ `WeatherUnavailableError`); repository `ITripWeatherRepository`; `TripDestinationEntity.geo|geoStatus`.

## Travel split (spec 159)

Pure services in `travel/domain/service`: `ShareAllocation` (`allocate`: largest-remainder split of a BRL amount in EQUAL / WEIGHTS / AMOUNTS, leftover cents to the payer's group first, a negative amount splits the same way, AMOUNTS that no longer close act as weights; `checkShare`: `SHARE_NO_PARTICIPANTS`, `SHARE_TRAVELER_INVALID`, `SHARE_AMOUNTS_MISMATCH {expected, actual}`, weights 0.1 to 99.9), `SplitGroups` (`buildGroups` household + stored guest groups of 2+ + solo guests, `isSplitAvailable` = 2+ groups, `checkGroups`, `dissolveSmallGroups`, `defaultGroupName`), `TripSplitBalance` (`balance`: paid / share / net per group and person, nets sum to zero) and `TripSplitView` (`buildSplitView`: items for finance targets and guest expenses, a split offered whole OR by part, counts, totals and the household cost). Entities in `TripSplitEntity`, enums `TripShareDefaultRule|State|Mode|TargetKind`, constants `MAX_SPLIT_GROUPS` 20, `MAX_GUEST_EXPENSES` 500, `MAX_BULK_TARGETS` 200.

## Travel settlements (spec 160)

- Pure travel services: `SettlementSides` (`resolveSide`, `isInternal`: sides are stored as travelers and resolve to the CURRENT group), `TripSettlementBalance` (`applySettlements`: net = splitNet + paidOut − received), `SettlementSuggestion` (`suggest`: greedy largest debtor against largest creditor, listed by debtor position; `planWaive`), `TripSettlementView` (`buildSettlementView`: groups after settlements, summary, `allSettled`), `SettlementRowPlan`. Enums `TripSettlementKind`, `TripSettlementFinanceMode`; `MAX_SETTLEMENTS` 500.
- Finance: `SettlementLinkRules.checkSettlementLink`, entities in `SettlementRow`, system categories `TRIP_SETTLEMENT_IN|OUT` (ids `…00000c`/`…00000d`, `exclude_from_totals`), `isTripSettlementCategoryId`, `TransactionExternalLock.TRIP_SETTLEMENT`.

## Travel savings goal (spec 161)

Pure `TripSavingsPlan` (`computeTripSavingsPlan`, `countedValue`, `monthsLeftBetween`, `perMonthOf`, `percentBpOf`): caps and negative values, months left (both months counted), per month rounded up to whole reais, percent in basis points, state order `FINISHED` > `DONE` > `PLAN_ONLY` > `BEHIND` > `ON_TRACK` (never `BEHIND` in the goal's first month), `transferBelowNeed`. Enums `TripSavingsSourceKind`, `TripSavingsGoalState`, `TripSavingsTransferReason`; `TripHomeLineKind.SAVINGS` (after `CHECKLIST` in `buildHomeLines`).

- **Spec 162:** pure travel service `TripWalletMath` (`averageCost`, `tripAverage`, `purchaseRate`, `diffBp`, `planProgress`, `countDifference`, `heldValue`, `leftover`, `exchangeResult`: rates as 6-place decimal strings on `bigint`, money in minor units, `perMonth` rounded up to a whole unit) and `TripHomeLineKind.CURRENCY`. Finance `TripTotals` takes an optional `TripWalletValuation { walletRates, purchaseTransferIds }`: `walletRateOf` wins over the row rate and the rate of the day, `isOutsideTotal` drops the fee row of a purchase transfer, `fxNeedsOf` skips wallet rows; `TripRow` carries `accountId`.
- **Spec 163:** pure finance `InvoiceCheck` (`baseFromRate`, `iofFor`, `confirmValue`, `groupTotals`, `averageEstimateRate`, integer cents, IOF in basis points, half up per row) and `EstimatedGroups` (card invoice and account groups with closing/due dates from `InvoiceCalculator`, closed first, other members only as a count); pure travel `TripClosing` (`isClosingAvailable`, `pendingItems` counts the kinds ESTIMATES/BOOKINGS/SETTLEMENTS/LEFTOVER/UNPAID, `pendingSentence`, `shouldBeClosed`).
- **Spec 164:** pure travel `TripIdeaEstimate` (`tripEstimate`: `total` = amount or amount × traveler count for `PER_PERSON`, `perPerson` = total ÷ travelers and `perDay` = total ÷ duration or planned trip days, half-up whole cents) and `TripRules` idea validation/transitions (dates, when 2000–2100/month with year, duration 1–366, estimate 1..10,000,000,000 cents, notes ≤ 1000, idea field rules, `TripStatus` transitions planning and back to idea, `TRIP_*_INVALID`/`TRIP_ESTIMATE_INVALID`/`TRIP_STATUS_NOT_ALLOWED` codes, IDEAS cursor `whenSort:createdAt|id`); `TripIdeaBlockers` (counts → `TripIdeaBlockerKind` list, `EXPENSES|BOOKINGS|ITINERARY|CHECKLIST|PACKING|BUDGET|SAVINGS_GOAL|WALLETS|CURRENCY_PLAN|SPLIT|SETTLEMENTS`); `TripEntity` dates optional with `isPlannedTrip`/`PlannedTrip`; `TripEntity` gains `whenYear|whenMonth|durationDays|estimateMode|estimateAmount|notes`; enum `TripEstimateMode`, `TripGroup.IDEAS`; `TripStatusSuggestion` returns none for `IDEA`; `TripCalendarEvents` builds no events for an idea and `ItinerarySchedule.scheduledOn`/`toSchedulePlaceIds` treat a missing date range as empty/unscheduled.

## Finance inbox, reinvestment and API tokens (spec 165)

- Finance: enums `FinanceInboxSource`, `FinanceInboxKind`, `FinanceInboxStatus`; entities `FinanceInboxItemEntity` and `InvestmentReinvestmentSettingsEntity`; repositories `IFinanceInboxRepository`, `IInboxVersionRepository` (same shape as `IFinanceOwnerVersionRepository` on the separate inbox versions) and `IReinvestmentSettingsRepository`. Pure services in `finance/domain/service`: `InboxAmount.parseLooseAmount` (`12.34`, `12,34`, `R$ 12,34`, `R$12.34`, `1.234,56`, dot grouping only for valid 3-digit groups so `1.234` = 1234 reais; integer cents > 0 and ≤ 10,000,000,000, else null), `ReinvestmentMath` (`ceil50` next R$ 50, `reinvestmentAmount(total, alreadyRecorded)` = `ceil50 − recorded` or 0, `reinvestmentDescription(monthIso, locale, topUp)` = "Reinvestimento dez/2026" / "Reinvestment Dec 2026" + " (complemento)"/" (top-up)", `firstDayOfMonth`, `lastDayOfMonth`), `InboxSourceMatch` (`normalizeInboxText` accent/case/trim; `matchSource(text, candidates)` exact then unique contains in either direction, returns the candidate id) and `InboxMessage.formatInboxMessage(locale, description, cents)` ("To record: X · R$ 12.34" / "Para lançar: X · R$ 12,34").
- Cross-module ports (spec 165): finance `IReinvestmentTotalsSource` (`REINVESTMENT_TOTALS_SOURCE`, `getTotals({ owner, ownerId, months })`) and investment `IReinvestmentSync` (`REINVESTMENT_SYNC = 'IReinvestmentSync'`, `sync({ owner, ownerId, months, actorUserId? })`); both are bound in the `@Global()` `ReinvestmentModule` (`src/api/finance/reinvestment.module.ts`).
- API tokens (`src/modules/api-token`, alias `@api-token/*`): enum `ApiTokenScope` (`FINANCE_INBOX_CREATE`), entity `ApiTokenEntity`, repository `IApiTokenRepository` and pure `ApiTokenRules` (`generateTokenValue` = `lpt_` + 43 base64url chars, `hashTokenValue` via `@shared/infra/token` `hashToken`, `prefixOf` first 4 chars after `lpt_`, `expiryFor('NEVER'|'DAYS_90'|'YEAR_1', now)`, `stateOf({ revokedAt, expiresAt, hasAccess }, now)` with precedence REVOKED > EXPIRED > NO_ACCESS > ACTIVE).
- Notifications (spec 165 FR 36): `NOTIFICATION_TYPES` gains `FINANCE_INBOX` (on by default; API preferences `types.FINANCE_INBOX`); `NotificationSnapshot` gains optional `reinvestmentCents` and `reinvestmentMonth` (`YYYY-MM`); pure notification domain service `FinanceInboxNoticeCopy` (`isLastDayOfMonth`, `reinvestmentLine(locale, monthIso, cents)`, `financeInboxLine(items, locale)` summing `snapshot.count` across owners and choosing the reinvestment line when the snapshot carries it; short month names and BRL formatting duplicated in the notification module, no finance import).

## "To record" items in projected numbers (spec 166)

`InboxProjection` (`domain/service/InboxProjection`): `InboxProjectionItem`, `effectiveDateOf(date, today)` (a past date counts today), `signedAmountOf`, `toProjectionItems`, `filterInbox(items, { accountIds, creditCardIds, categoryIds, q, paid, kind })`, `inboxShare`, `inboxByInvoiceMonth(items, card, paidMonths)`. `InvoiceTotal`/`Invoice` gain `inboxAmount|inboxCount` (inside `projected*`), `AccountWithBalances` gains `inboxAmount|inboxCount`, `DatedAmount`/`cardsDue` gain `inbox?`, `DayBalance.inbox`, `DashboardRow.inbox`/`categoryId: null`, `MonthSummary.inbox*`, `BalancePoint.inbox`.

## Financings (spec 167)

Pure `FinancingSchedule` (`domain/service`): `computeSchedule` month by month from `startMonth` (interest = round(B × r) on the opening balance, amortization = round(B / N), last installment = balance; payments apply fees → interest → principal; unpaid interest capitalizes; an extra payment resets the amortization per mode — `REDUCE_TERM` keeps the previous amortization and `N = ceil(B / A)`; balance adjustments and term changes apply at the close of their month, a term change on an unsettled current month applies to it); `monthlyRate`/`equivalentRate`, `paymentDateOf` (short months use the last day). `settled` = a non-extra payment exists, so an extra amortization never settles the installment. Also `FinancingHistory`, `FinancingMessages`, entities `FinancingEntity` (`feesTotal`) and `FinancingEventEntity`, repository `IFinanceFinancingRepository`.

### Fixed installment (spec 171)

`computeSchedule` keeps the kind in force (`fixedAmount`): the financing's own (`termKind`/`installmentAmount` on `ScheduleFinancing`) until a `TERM_CHANGE` (back to SAC) or the new `PAYMENT_CHANGE` event (`installmentAmount`) applies (from the current month when it is unsettled, else from the next). With a fixed amount `V`: `interest = round(B × r)`, `amortization = min(B, max(0, V − interest − fees))`, `installment = amortization + interest + fees`, `remaining`/`total` come from `monthsToPayOff` (the months `V` needs), the loop stops at `FIXED_MAX_MONTHS` (600). Paying more than the month's amortization always shortens the term (`V` kept); an `EXTRA_PAYMENT` with `REDUCE_INSTALLMENT` sets `V' = reducedInstallmentAmount(B', r, N, fees)` (`ceil`, `N` = months the old `V` still needed after that month) from the next month. `MonthResult.installmentAmount` is the `V` in force (null: SAC); `FinancingSchedule.belowMinimum`/`minimumInstallment` (`minimumInstallmentOf` = `round(B × r) + fees + 1`). `FinancingEntity` gains `termKind`/`installmentAmount`, `FinancingEventEntity` gains `installmentAmount` and kind `PAYMENT_CHANGE`; `FinancingHistory` adds `PAYMENT_CHANGE` items and `previous` terms. SAC schedules compute exactly as before.

## Savings goals (spec 168)

Pure `SavingsMath` (`@shared/domain/service/SavingsMath`: `countedValue`, `monthsLeftBetween`, `perMonthOf` rounded up to whole reais, `percentBpOf`, shared with `TripSavingsPlan`), `GoalSavings` (`countSource`, `cameInOf`, `capFreeOf`, `overlapsOf`: warns on a source that counts whole without a cap) and `GoalPlan` (`neededOf`, `leftOf`, `planRows`, `stateOf` in the order DONE, OVERDUE, NO_SOURCE, AHEAD, BEHIND, ON_TRACK, `itemDateOf`, `nextItemAction`). Entities `GoalEntity` (+sources) and `GoalMonthEntity`; ports `IFinanceGoalRepository` and `IGoalExternalSource`; `InboxProjection` items carry `toAccountId` and `outsideTotals` (TRANSFER/CONTRIBUTION never change income or expense).

## Investment review panel (spec 170)

Pure `SectorLabels` (`sectorLabel`: pt-BR label for the English sector names brapi sends, unknown names kept as received and cut at `SECTOR_MAX` 60; `sectorKey`: lower case, no accents, single spaces, used to compare sectors). `AllocationView` carries `maxAssetInClassBp` per class and `AllocationTarget.maxAssetInClassBp`. `application/service/ReviewContext` (`buildReviewContext`) builds the "Dados para responder" numbers from the owner's active rows (loaded once): `toReviewNumbers` for the portfolio share, `toAllocationAssets` + `buildAllocationView` for class numbers and the ideal weight, room = `round(limit * base / 10000) - asset value` (negative when over; base = portfolio total or class value), the 5 largest open positions (value desc, then ticker), sector share and count by `sectorKey`, price block in BRL at the stored rate (USD without a rate = null), 12 month change from the nearest close on or before `today - 365`. Fixed income and private assets only carry `resultBp`.

## Upcoming inbox (spec 172)

Pure `UpcomingInbox` (`UpcomingItem`, `UpcomingOrigin`, `upcomingKey`, `horizonMonths`, `buildOrigins`, `buildTotals`, `sortItems`) and `UpcomingOrigins` (per-origin builders: installments from the 167 schedule not `settled`, goal months from `planRows` minus the transfer series, reinvestment `ceil50` of the planned incomes with `estimated`). `InboxProjectionItem` gains optional `upcoming`/`key` and an optional `item` (an upcoming row has no stored item); `toUpcomingProjectionItem` and `isUpcomingProjection`.

## Routines (spec 173)

`src/modules/routine/domain`: entities `RoutineEntity` (+ `RoutineSummaryView`, `toSummaryView`: assignee union only on family routines, `readOnly` on an archived family), `RoutineTaskEntity` (`isTaskArchived`: the task or its routine), `OwnerAccess`; value objects `TaskFrequency` / `TaskTimeOfDay` (`parseTaskFrequency`, `parseTaskTimeOfDay`: shape, limits, ascending unique ISO weekdays only for WEEK, `TIMES_PER_WEEK` 1-6, `ONCE` alone, `HH:MM`, extra fields refused; they throw `RoutineError(code)`); pure `RoutineSchedule` (`isDueOn`, `dueDatesBetween`, `weekTarget`, `isoWeekday`; UTC date math, DAY from the start, WEEK weekdays of every n-th Monday-Sunday week counted from the start week, MONTH/YEAR day-of-start with month-end clamp and 29 Feb to 28 Feb, never before the start or after the end, `TIMES_PER_WEEK` no dates; `fixtures.ts` is copied by the front), `RoutineRules` (`nameKey`, `normalizeName`, `assertDates`, `weekdaysToMask`/`maskToWeekdays`, `assertAssigneesForOwner`), `RoutineCursor` (opaque base64url keyset cursor), enums and `ROUTINE_LIMITS`/`ROUTINE_INTERVAL_LIMITS`/defaults. `IRoutineRepository` takes plain ids and inputs; the mask is private to `RoutineTaskMapper`.

## Routine marks and the day (spec 174)

Entities `RoutineTaskMarkEntity` (dates `YYYY-MM-DD`), `DayTask` (an active task plus its routine fields). Pure services: `LocalDay` (`clockIn(timeZone, now)` -> `{ today, minutes }` with an invalid zone falling back to `America/Sao_Paulo`, `resolveTimeZone`, `addDays`, `daysBetween`, `weekBounds` Monday-Sunday), `OccurrenceState` (`occurrencePeriod`, `occurrenceState`: marked wins; past unmarked `OVERDUE`; today `EXACT` late when now > time, `PERIOD` at its end 12:00/18:00, evening and `ANY` never late on their day; future never), `MarkRules` (`assertDate` window `ROUTINE_MARK_WINDOW_DAYS = 7`, `ONCE` any past date, `MARK_DATE_NOT_DUE`/`MARK_DATE_OUT_OF_RANGE`; `assertDoneBy`; `markId` uuid v5 with `ROUTINE_MARK_NAMESPACE`; `normalizeSkip` 200 chars; `markWindow`), `DayOccurrences.build` (items, previous, upcoming (max `ROUTINE_UPCOMING_LIMIT` 20), week goals, summary; order `EXACT` by time, `PERIOD`, `ANY`, then routine name, task name (accent-insensitive), id). Decision: an unmarked `TIMES_PER_WEEK` occurrence is `OVERDUE` only on today after its time, never on other days (it has no fixed due date). Enums `RoutineMarkStatus`, `RoutineSkipReasonKey`, `OccurrenceStateValue`; six new `RoutineErrorCode`s. Repository `IRoutineMarkRepository` (`findDayTasks`, `findMarks`, `findTaskForMark`, `withTaskLock` with `MarkTx`, `countByRoutine`, `countByTasks`).

## Routine rotation (spec 175)

`RoutineRotation { anchorDate, anchorPosition, memberIds, unit }` (value object); `RoutineTaskEntity` gains `assignmentMode` and `rotation`; `RoutineTaskMarkEntity.turnUserId`. Pure services: `RoutineSchedule.countDueBetween` (closed form for DAY/WEEK, step loop for MONTH/YEAR), `firstDueOnOrAfter`, `nextDueAfter`; `LocalDay.periodStart`/`periodsBetween` (Monday weeks, calendar months); `RotationTurn.turnOn`/`turnPositionOn`/`nextAfter`/`nextTurns` (turn = `memberIds[(anchorPosition + k) mod n]`, `k` = due dates (`OCCURRENCE`) or periods holding a due date (`WEEK`/`MONTH`) since the anchor, negative before it; no per-day scan; shared `fixtures.ts` the front copies); `RotationRules.assertValid` (the seven 422 codes), `anchorFor`, `shouldReanchor`, `currentStart`, `afterMemberLeaves` (`ROTATION | SINGLE | NONE | UNCHANGED`); `DayOccurrences.rotationFields`. `IRoutineRepository.reanchorRotationsOfMember`, `RoutineTaskWrite.rotation` (`undefined` untouched, `null` back to `ASSIGNEES`, object replaces in full), `RoutineMarkWrite.turnUserId`. `TIMES_PER_WEEK` has a turn on every date of its week (anchor `max(startDate, today)`).

## Routine weight and load (spec 176)

`RoutineTaskEntity.weight` (1-5, `ROUTINE_TASK_WEIGHT`), `RoutineTaskMarkEntity.weight: null | number`. `RoutineRules.assertWeight` (`WEIGHT_INVALID` for a non-integer or out-of-range value, then `WEIGHT_NOT_ALLOWED` for a personal task whose weight differs from the stored/default 2). Pure `RoutineLoad` (shared `fixtures.ts` the front copies): `loadsForWeek` (one assignee in the family: weight x due dates in the week to that member; `ROTATION`: each due date to the turn person via `RotationTurn.turnOn`; `TIMES_PER_WEEK` counts its target once, to the week's turn in a rotation; zero or 2+ assignees, or an assignee who is not a member: `unassigned`, never split), `doneLoads` (null and non-member doers dropped), `balance` (`mean`, `spread`, `tolerance = max(2, 0.2 x mean)`, balanced when `spread <= tolerance`, fewer than 2 members always balanced), `suggestMoves` (single-assignee `ASSIGNEES` tasks with occurrences, best target per task, strictly lower spread, sorted `spreadAfter`, weight desc, name, max 3), `weekPhase`/`weekRangeOf`. `IRoutineMarkRepository.findFamilyTasks` and `sumDoneWeights` (`DoneWeightRow`), `RoutineTaskUpdate.expectedAssigneeIds`, `RoutineMarkWrite.weight`. Error codes added: `WEIGHT_INVALID`, `WEIGHT_NOT_ALLOWED`, `TASK_ASSIGNEES_CHANGED` (409), `WEEK_NOT_MONDAY`, `WEEK_OUT_OF_RANGE`.

## Routine requests and overrides (spec 177)

Entities `RoutineSwapRequestEntity`, `RoutineTurnOverride`; enums `RoutineSwapKind|Status|Resolution`, `RoutineTurnOverrideSource`, `SwapNotAllowedReason`; constants `SWAP_REQUEST_DAYS_AHEAD` (14), `SWAP_MESSAGE_MAX` (200), `SWAP_OPTIONS_MAX` (60), `SWAP_RETENTION_DAYS` (90), `SWAP_FEEDBACK_HOURS` (24); `RoutineError` carries optional `details` (`{ reason }`, `{ status }`). Pure services (all of them under `src/modules/routine/domain/service`): `OccurrenceOwner` (`ownerOn`: override, else the rotation turn, else the single assignee, `TIMES_PER_WEEK` never reads an override; `computedOwnerOn`, `hasOwner`, `ownerKey(taskId, date)`; shared `fixtures.ts` `OWNER_CASES` the front copies; the ONLY place that answers "whose is it": `DayOccurrences`, `RoutineLoad` and `SetTaskMarkUseCase` no longer call `RotationTurn` directly), `SwapRules` (`assertRequestable` in the order NOT_FAMILY, TIMES_PER_WEEK, ASSIGNMENT_MODE, OUT_OF_RANGE, NOT_OWNER, MARKED, OVERDUE, ALREADY_REQUESTED; `assertDirectChange`; `normalizeMessage`; `eligibleRecipients`), `SwapExpiry` (`expiresAt` in the requester's zone, `earliest`, `effectiveStatus`: an OPEN request at or after `expiresAt` reads `EXPIRED`), `SwapView` (`isIncoming`, `nobodyLeft`), `SwapCascade` (`ownershipChanged`, `overrideStillValid`), and `LocalDay.localInstant(date, minutes, timeZone)` (inverse of `clockIn`, DST safe; 1440 = next day 00:00). `DayOccurrences.ownerFields` replaces `rotationFields`; `OccurrenceData` gains `ownerUserId`, `override`, `request`, `canRequest`. `RoutineLoad.loadsForWeek` takes `overrides` (an accepted swap moves each occurrence's weight; an override to a non-member is dropped; the internal `overridden` marker keeps a move suggestion from starting at an override). Repository `IRoutineSwapRepository` (`withTasksLock` sorts and de-duplicates ids, one `FOR UPDATE`; `SwapTx`; plain reads) and `MarkTx.findOverride` / `expireOpenRequests`. Notification module: `ROUTINE_SWAP`, `ROUTINE` module, `NOTIFICATION_TYPE_GROUPS.ROUTINE`, snapshot fields `swapEvent`, `swapKind`, `requestId`, `actorName`, `taskName`, `theirsName`, `yoursName`, `when`; `RoutineSwapNoticeCopy` (the five texts of the spec, en-US and pt-BR, `whenLabel`); activity entity types `ROUTINE_SWAP_REQUEST`, `ROUTINE_TURN_OVERRIDE`.

## Routine week grid (spec 178)

`WeekOccurrences` (`domain/service/WeekOccurrences`): `buildWeek` (items with `rowUserId`, goals of `TIMES_PER_WEEK` tasks, people) and `orderPeople` (viewer, members by name, former members by name); `fixtures.ts` is mirrored by the front. It builds each occurrence with the exported `DayOccurrences.buildOccurrence` (shared with the day read), so state, owner, `canRequest` and `request` never diverge. Enum `RoutineWeekPersonKind`. Row rule: personal -> viewer; family -> the stored `turnUserId` of the mark, else the owner of the date when it is a member or the viewer, else `null`. Repository read `findWeekTasks` (same shape as `findDayTasks`, no archived filters).

## Routine overdue and missed (spec 179)

`MissedRule` (`domain/service/MissedRule`): `missedDay(task, dueDate)` (`null` for ONCE and TIMES_PER_WEEK, else the earlier of `nextDueAfter` and due + `MISSED_AFTER_DAYS`, with `MissedBy`) and `isMissed`; `fixtures.ts` (`MISSED_CASES`) is mirrored by the front. `occurrenceState` takes the task (`ScheduledTask & { time }`) and returns `MISSED`. `MissedStreak`: `closedOccurrences` (DONE / SKIPPED / MISSED of the last 60 days, ended TIMES_PER_WEEK weeks at their Sunday, owner = stored turn else `ownerOn`) and `buildAlerts` (per current member, newest first, MISSED adds one, DONE or SKIPPED stops, threshold 3). `OverdueList`: `buildOverdue` (groups, order, `missed`, `counts`, alerts via `buildTaskAlerts`); `listOpenPast` and `myOverdueCount` live in `DayOccurrences` (shared with the day read) and are re-exported. `OccurrenceData` gains `missedOn`. `MarkRules.assertBatchDate` and the enums `MarkNotAllowedReason`, `MissedBy`, `SwapNotAllowedReason.MISSED`, `RoutineErrorCode.MARK_NOT_ALLOWED`; constants `MISSED_AFTER_DAYS`, `MISSED_STREAK_LOOKBACK_DAYS`, `MISSED_STREAK_THRESHOLD`, `SKIP_BATCH_MAX`, `ROUTINE_DAY_PREVIOUS_LIMIT`, `ALERT_DUE_DATES_MAX`. `MarkTx` gains `findMany`, `findOverrides`, `createMany` (one `createManyAndReturn`) and `expireOpenRequestsOn`.

## Routines Home card (spec 181)

Pure services in `routine/domain/service`: `OnlyMine` (`isMine(occurrence, viewerId)`, structural input `{ ownerUserId, task: { assigneeIds, assignmentMode, routine: { ownerType } } }`: personal routine -> true; owner -> owner is the viewer; rotation without a turn -> false; else no assignee or the viewer among them; the front `isKept` mirrors it), `RoutineHomeOrder` (`comparePending`: OVERDUE first, then EXACT by `HH:mm`, PERIOD morning/afternoon/evening, ANY, then `nameKey`, then id; `compareWeekGoals`: `done/target` ascending by cross multiplication, then name, then id; NOT `byOrder` of the day read). `myOverdueCount(items, viewerId, before?)` takes an optional exclusive upper bound on `dueDate`; `SwapView.countIncoming(requests, { archivedFamilyIds, dismissed, now, viewerId })` was extracted from `GetRoutineDayUseCase`. Constants `ROUTINE_HOME_PENDING_LIMIT = 30`, `ROUTINE_HOME_WEEK_GOALS_LIMIT = 3`.

## Routines task history (spec 182)

Pure services in `routine/domain/service`, all reusing `occurrenceState` / `MissedRule` (so MISSED is the 179 rule on the history, the Overdue screen and the alerts): `ScheduleChange.changesDueDates` (frequency, weekdays order ignored, or start date), `TaskHistoryWindow` (`historyWindow`: `countFrom = max(startDate, scheduleChangedOn)`, `countUntil` = today or the archive date in the viewer zone, `lookbackStart`, `lowerBound`; `monthRange`, `assertMonthInRange` -> `MONTH_OUT_OF_RANGE`, `historyPeriodStart`), `TaskOccurrenceOutcomes` (`countedOutcomes`: due dates with state plus future dates done ahead, frozen clock when archived; `offScheduleMarks`; `dayActions`; `daysEarly`), `TaskStreak` (`streakAndRecord`, `weekOutcomes` for TIMES_PER_WEEK weeks dated at their Monday), `TaskCompletion` (`completion`, `roundRate` half up), `TaskDoers` (raw ids and counts; names are resolved by the API layer) and the composer `TaskHistoryStats` (`buildTaskStats` for the history route, `summarize` for the detail chips: ONE source of the numbers). `LocalDay` gains `addMonths` (clamps the day), `monthOf`, `monthBounds`, `dayIn`. Constants `HISTORY_LOOKBACK_MONTHS = 12`, `HISTORY_PERIOD_DAYS`; enums `HistoryAction`, `HistoryDayKind`, `HistoryOffScheduleReason`, `HistoryPeriod`; `RoutineErrorCode.MONTH_OUT_OF_RANGE`. `RoutineTaskEntity.scheduleChangedOn`; `ArchivedTaskView` now carries frequency, time and dates; `MarkLite` is the four-column mark.

## Routines person summary and report (spec 183)

Pure services in `routine/domain/service`, built on the 182 (`TaskHistoryWindow`, `TaskOccurrenceOutcomes`, `TaskStreak`, `TaskCompletion`) and 177-179 ones (`OccurrenceOwner`, `OccurrenceState`, `MissedRule`, `MissedStreak`) so the numbers equal the other screens: `ReportPeriod` (`reportPeriod`, `periodOf`, `previousPeriod`, `periodBuckets`, `belongsTo`; range 12 months, `PERIOD_START_INVALID` / `PERIOD_OUT_OF_RANGE`), `ReportOccurrences` (`buildReportUnits`: one `ReportUnit` per closed occurrence or `TIMES_PER_WEEK` week with its owner, one `DoneEntry` per counted DONE mark with its weight; weekly weeks dated at the Sunday, owner by the Monday turn; a past period reads its last week as ended), `PersonSummary` (`summarizePeople`: cards, covering counted once on each side, load, fair share, former members, order), `RoutineSummary` (`overviewOf`, `rateDelta`, `summarizeRoutines`, `buildSeries`), `ReportHighlights` (`topStreaks`, `mostMissed`, `alertRuns` over `closedOccurrences`), `ReportPersonItems` (`personItems`, `filterItems`), `ReportNotice` (`periodsEndingBefore`, `noticeNumbers`). New `ReportMark` (seven scalar mark columns), optional `DayRoutine.archivedAt`, constants and enums `REPORT_*`, `ReportKind`, `ReportFilter`, `ReportRelation`, `ReportPersonKind`. Notification side: `RoutineReportCopy` (push text, numbers only) and `composeReport`.

## Routine templates (spec 184)

`RoutineTemplateEntity` / `RoutineTemplateTaskEntity` / `RoutineTemplateView` (`toTemplateView`: `canWrite` false for an archived family, `templateItemData`: count and first 3 names) in `routine/domain/entity`; constants `ROUTINE_TEMPLATE_LIMITS` (name 60, description 500, 100 tasks, 50 templates), `RoutineTemplateGroup` (HOME, PET, WORKOUT, HEALTH, STUDY) and the error codes `ROUTINE_TEMPLATE_NAME_TAKEN` (409), `ROUTINE_TEMPLATE_LIMIT`, `ROUTINE_TEMPLATE_EMPTY`, `ROUTINE_TEMPLATE_NOTHING_TO_ADD` (422). Pure services: `RoutineTemplatePresets` (11 presets in code, both locales, `routinePresets(locale)`, `findPreset`, `PRESET_KEYS`), `RoutineTemplateRules` (`assertTemplateName`, `assertTemplateTasks`, `assertTemplateLimit`), `TemplateFromRoutine` (`templateTasksFromRoutine`: active tasks in the 173 order, weight 2 for a personal routine) and `TemplateTaskApply` (`applyTemplateTasks`: the ONE place that turns template tasks into task writes; starts today, `FAIL` or `SKIP` duplicates by the name key, personal weight dropped, family weight 1-5, capacity check `TASK_LIMIT { limit, count, adding }`). `IRoutineTemplateRepository` and two additions to `IRoutineRepository` (`createRoutineWithTasks`, `createTasksLocked`).
