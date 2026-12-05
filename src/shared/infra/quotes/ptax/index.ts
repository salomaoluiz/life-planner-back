import { Injectable } from '@nestjs/common';
import axios from 'axios';

import { trackedCall } from '../call-reporter';
import { FxQuote, IPtaxRates, QuoteSourceNoDataError, toSourceError } from '../types';

const PTAX_API =
  'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarDia(dataCotacao=@dataCotacao)';
const PTAX_CURRENCY_API =
  'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoMoedaDia(moeda=@moeda,dataCotacao=@dataCotacao)';
const TIMEOUT_MS = 5000;
const LOOKBACK_DAYS = 7;

interface RawPtax {
  value?: { cotacaoCompra?: number; dataHoraCotacao?: string }[];
}
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function mmddyyyy(date: Date): string {
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dayOfMonth = String(date.getUTCDate()).padStart(2, '0');

  return `'${month}-${dayOfMonth}-${date.getUTCFullYear()}'`;
}

// Spec 132: BCB PTAX (Olinda OData), the fallback of the USD-BRL rate. Weekends and holidays have no quotation, so
// it walks back up to a week.
@Injectable()
export class PtaxRates implements IPtaxRates {
  // Spec 145 FR 12: the bulletins of the day (or of the last business day before it, up to a week back); the last
  // one of the day is the closing PTAX. USD has its own endpoint (`getUsdBrl`), any other currency uses `moeda`.
  async getDailyRate(currency: string, date: string): Promise<FxQuote> {
    const match = ISO_DATE.exec(date);
    const start = match ? new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])) : new Date();

    for (let back = 0; back < LOOKBACK_DAYS; back += 1) {
      const day = new Date(start.getTime() - back * 86_400_000);
      let data: RawPtax;

      try {
        ({ data } = await trackedCall('PTAX', async () =>
          axios.get<RawPtax>(currency === 'USD' ? PTAX_API : PTAX_CURRENCY_API, {
            params: {
              ...(currency === 'USD' ? {} : { '@moeda': `'${currency}'` }),
              '@dataCotacao': mmddyyyy(day),
              $format: 'json',
              $orderby: 'dataHoraCotacao desc',
              $top: 1,
            },
            timeout: TIMEOUT_MS,
          }),
        ));
      } catch (error) {
        throw toSourceError(error);
      }

      const row = data.value?.[0];
      const rate = Number(row?.cotacaoCompra);

      if (Number.isFinite(rate) && rate > 0) {
        const quotedAt = row?.dataHoraCotacao
          ? new Date(row.dataHoraCotacao.replace(' ', 'T') + 'Z')
          : day;

        return {
          quotedAt: Number.isNaN(quotedAt.getTime()) ? day : quotedAt,
          rate: rate.toFixed(6),
          source: 'PTAX',
        };
      }
    }

    throw new QuoteSourceNoDataError(`PTAX answered without a ${currency} rate`);
  }

  async getUsdBrl(): Promise<FxQuote> {
    const now = new Date();

    for (let back = 0; back < LOOKBACK_DAYS; back += 1) {
      const date = new Date(now.getTime() - back * 86_400_000);
      let data: RawPtax;

      try {
        ({ data } = await trackedCall('PTAX', async () =>
          axios.get<RawPtax>(PTAX_API, {
            params: {
              '@dataCotacao': mmddyyyy(date),
              $format: 'json',
              $orderby: 'dataHoraCotacao desc',
              $top: 1,
            },
            timeout: TIMEOUT_MS,
          }),
        ));
      } catch (error) {
        throw toSourceError(error);
      }

      const row = data.value?.[0];
      const rate = Number(row?.cotacaoCompra);

      if (Number.isFinite(rate) && rate > 0) {
        const quotedAt = row?.dataHoraCotacao
          ? new Date(row.dataHoraCotacao.replace(' ', 'T') + 'Z')
          : now;

        return {
          quotedAt: Number.isNaN(quotedAt.getTime()) ? now : quotedAt,
          rate: rate.toFixed(6),
          source: 'PTAX',
        };
      }
    }

    throw new QuoteSourceNoDataError('PTAX answered without a rate');
  }
}
