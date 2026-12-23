import { Inject, Injectable } from '@nestjs/common';

import FinanceInboxItemEntity from '@finance/domain/entity/FinanceInboxItemEntity';
import FinancingEntity from '@finance/domain/entity/FinancingEntity';
import FinancingEventEntity from '@finance/domain/entity/FinancingEventEntity';
import { FinanceInboxKind, FinanceInboxSource, FinanceInboxStatus } from '@finance/domain/enum';
import {
  FinancingPaymentRow,
  IFinanceFinancingRepository,
  IFinanceInboxRepository,
} from '@finance/domain/repository';
import {
  FinancingLocale,
  installmentDescription,
  localeOfDescription,
} from '@finance/domain/service/FinancingMessages';
import {
  computeSchedule,
  FinancingSchedule,
  paymentDateOf,
  ScheduleEvent,
  SchedulePayment,
} from '@finance/domain/service/FinancingSchedule';

export interface FinancingState {
  events: FinancingEventEntity[];
  financing: FinancingEntity;
  // The inbox item of the current month, whatever its status.
  item: FinanceInboxItemEntity | undefined;
  payments: FinancingPaymentRow[];
  schedule: FinancingSchedule;
}

// Spec 167 FR 6-10: installment rows (`financing_month`) and extra payments (event rows) become schedule payments.
export function scheduleOf(
  financing: FinancingEntity,
  payments: FinancingPaymentRow[],
  events: FinancingEventEntity[],
  currentMonth: string,
): FinancingSchedule {
  const schedulePayments: SchedulePayment[] = [];

  for (const payment of payments) {
    if (payment.month) {
      schedulePayments.push({ amount: payment.amount, month: payment.month });
    } else if (payment.eventId) {
      schedulePayments.push({
        amount: payment.amount,
        extra: true,
        mode: payment.mode ?? undefined,
        month: payment.date.slice(0, 7),
      });
    }
  }

  const scheduleEvents: ScheduleEvent[] = [];

  for (const event of events) {
    if (event.kind === 'BALANCE_ADJUSTMENT') {
      scheduleEvents.push({
        balance: event.balance ?? 0,
        date: event.date,
        id: event.id,
        kind: 'BALANCE_ADJUSTMENT',
      });
    } else if (event.kind === 'PAYMENT_CHANGE') {
      scheduleEvents.push({
        date: event.date,
        id: event.id,
        installmentAmount: event.installmentAmount ?? 1,
        kind: 'PAYMENT_CHANGE',
      });
    } else if (event.kind === 'TERM_CHANGE') {
      scheduleEvents.push({
        date: event.date,
        id: event.id,
        installments: event.installments ?? 1,
        kind: 'TERM_CHANGE',
      });
    }
  }

  return computeSchedule({
    currentMonth,
    events: scheduleEvents,
    financing: {
      feesTotal: financing.feesTotal,
      installmentAmount: financing.installmentAmount,
      installments: financing.installments,
      mode: financing.amortizationMode,
      principal: financing.principal,
      rateUnit: financing.rateUnit,
      rateValue: financing.rateValue,
      startMonth: financing.startMonth,
      termKind: financing.termKind,
    },
    payments: schedulePayments,
  });
}

// Spec 167: loads the schedule state of financings in three queries (payments, events, month items) and keeps the
// one OPEN "To record" item of the current month in step with it (FR 13-15). Never touches RECORDED/DISCARDED items.
@Injectable()
export class FinancingStateService {
  constructor(
    @Inject('IFinanceFinancingRepository')
    private readonly financingRepository: IFinanceFinancingRepository,
    @Inject('IFinanceInboxRepository')
    private readonly inboxRepository: IFinanceInboxRepository,
  ) {}

  async load(financings: FinancingEntity[], today: string): Promise<FinancingState[]> {
    if (financings.length === 0) {
      return [];
    }

    const ids = financings.map((financing) => financing.id);
    const month = today.slice(0, 7);
    const [payments, events, items] = await Promise.all([
      this.financingRepository.findFinancingPayments(ids),
      this.financingRepository.findFinancingEvents(ids),
      this.inboxRepository.findFinancingItems(ids, `${month}-01`),
    ]);

    return financings.map((financing) => {
      const ownPayments = payments.filter((row) => row.financingId === financing.id);
      const ownEvents = events.filter((row) => row.financingId === financing.id);

      return {
        events: ownEvents,
        financing,
        item: items.find((row) => row.financingId === financing.id),
        payments: ownPayments,
        schedule: scheduleOf(financing, ownPayments, ownEvents, month),
      };
    });
  }

  // Creates, updates or deletes the OPEN item of the current month. Returns the item that is open afterwards.
  async sync(
    financing: FinancingEntity,
    today: string,
    locale?: FinancingLocale,
  ): Promise<FinancingState> {
    const [state] = await this.load([financing], today);
    const open = await this.syncState(state, today, locale);

    return { ...state, item: open ?? (state.item?.status === 'OPEN' ? undefined : state.item) };
  }

  async syncState(
    state: FinancingState,
    today: string,
    locale?: FinancingLocale,
  ): Promise<FinanceInboxItemEntity | null> {
    const { financing, item, schedule } = state;
    const month = today.slice(0, 7);
    const row = schedule.months.find((entry) => entry.month === month);
    const due = row !== undefined && !row.settled && financing.archivedAt === null;

    if (item?.status === FinanceInboxStatus.OPEN) {
      if (!due) {
        await this.inboxRepository.deleteInboxItem(item.id);

        return null;
      }

      return this.inboxRepository.updateInboxItem(item.id, {
        accountId: financing.accountId,
        amount: row.installment,
        categoryId: financing.categoryId,
        description: installmentDescription(
          financing.name,
          row.number,
          row.total,
          locale ?? localeOfDescription(item.description),
        ),
      });
    }

    if (item || !due) {
      return null;
    }

    return this.inboxRepository.createInboxItem({
      accountId: financing.accountId,
      amount: row.installment,
      categoryId: financing.categoryId,
      currency: 'BRL',
      date: paymentDateOf(month, financing.paymentDay),
      description: installmentDescription(financing.name, row.number, row.total, locale ?? 'pt-BR'),
      financingId: financing.id,
      kind: FinanceInboxKind.EXPENSE,
      month: `${month}-01`,
      owner: financing.owner,
      ownerId: financing.ownerId,
      source: FinanceInboxSource.FINANCING,
    });
  }
}
