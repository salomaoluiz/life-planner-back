import axios from 'axios';

import { QuoteSourceNoDataError, QuoteSourceUnavailableError } from '../types';
import { B3Events } from './index';
import { envWith, mocks } from './index.mocks';

jest.mock('axios');
jest.mock('../throttle');

const getSpy = jest.mocked(axios.get);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('B3Events.getEvents', () => {
  it('SHOULD call B3 ONCE per issuer AND keep the rows of the ticker share class (and the ones with no class)', async () => {
    getSpy.mockResolvedValue({ data: mocks.supplement });
    const events = new B3Events(envWith());

    const preferred = await events.getEvents('PETR4');
    const common = await events.getEvents('PETR3');

    expect(getSpy).toHaveBeenCalledTimes(1);
    expect(preferred.income.map((row) => row.amountPerUnit)).toEqual(['0.5123', '1234.5']);
    expect(common.income.map((row) => row.amountPerUnit)).toEqual(['9', '1234.5']);
  });

  it('SHOULD ask by issuer code AND map cash and stock provisions', async () => {
    getSpy.mockResolvedValueOnce({ data: mocks.supplement });

    const events = await new B3Events(envWith()).getEvents('petr4');

    const url = getSpy.mock.calls[0][0] as string;
    const payload = JSON.parse(Buffer.from(url.split('/').pop() as string, 'base64').toString());

    expect(payload).toEqual({ issuingCompany: 'PETR', language: 'pt-br' });
    expect(events.income).toEqual([
      {
        amountPerUnit: '0.5123',
        currency: 'BRL',
        exDate: '2026-11-03',
        paymentDate: '2026-11-20',
        ticker: 'PETR4',
        type: 'JCP',
      },
      {
        amountPerUnit: '1234.5',
        currency: 'BRL',
        exDate: '2026-11-04',
        paymentDate: null,
        ticker: 'PETR4',
        type: 'DIVIDEND',
      },
    ]);
    expect(events.corporate.map((event) => event.type)).toEqual([
      'SPLIT',
      'REVERSE_SPLIT',
      'BONUS',
    ]);
    expect(events.corporate[1]).toMatchObject({ ratioFrom: '10', ratioTo: '1' });
    expect(events.corporate[2]).toMatchObject({ bonusPercent: '10' });
  });

  it('SHOULD treat a 404 as no data AND ask for issuers with a digit (B3SA)', async () => {
    getSpy.mockResolvedValueOnce({ data: '', status: 404 });

    await expect(new B3Events(envWith()).getEvents('B3SA3')).rejects.toBeInstanceOf(
      QuoteSourceNoDataError,
    );

    const url = getSpy.mock.calls[0][0] as string;
    const payload = JSON.parse(Buffer.from(url.split('/').pop() as string, 'base64').toString());

    expect(payload.issuingCompany).toBe('B3SA');
    expect(
      (getSpy.mock.calls[0][1] as { validateStatus: (s: number) => boolean }).validateStatus(404),
    ).toBe(true);
  });

  it('SHOULD throw no-data WHEN the issuer is unknown AND unavailable WHEN turned off', async () => {
    getSpy.mockResolvedValueOnce({ data: [] });
    await expect(new B3Events(envWith()).getEvents('HGLG11')).rejects.toBeInstanceOf(
      QuoteSourceNoDataError,
    );

    await expect(new B3Events(envWith()).getEvents('AB')).rejects.toBeInstanceOf(
      QuoteSourceNoDataError,
    );
    await expect(new B3Events(envWith(false)).getEvents('PETR4')).rejects.toBeInstanceOf(
      QuoteSourceUnavailableError,
    );
  });

  it('SHOULD map a failing call to a source error', async () => {
    getSpy.mockRejectedValueOnce({ response: { status: 503 } });

    await expect(new B3Events(envWith()).getEvents('PETR4')).rejects.toThrow('503');
  });
});
