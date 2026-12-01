import { EnvService } from '@shared/infra/env/env.service';

function envWith(b3EventsEnabled = true) {
  return { b3EventsEnabled } as unknown as EnvService;
}

const mocks = {
  supplement: [
    {
      cashDividends: [
        {
          isinCode: 'BRPETRACNPR6',
          label: 'JRS CAP PROPRIO',
          lastDatePrior: '03/11/2026',
          paymentDate: '20/11/2026',
          rate: '0,5123',
        },
        { isinCode: 'BRPETRACNOR9', label: 'DIVIDENDO', lastDatePrior: '03/11/2026', rate: '9' },
        { label: 'DIVIDENDO', lastDatePrior: '04/11/2026', paymentDate: '', rate: '1.234,5' },
        { label: 'DIVIDENDO', lastDatePrior: 'bad', rate: '1' },
        { label: 'DIVIDENDO', lastDatePrior: '05/11/2026', rate: '0' },
      ],
      stockDividends: [
        { factor: '2', label: 'DESDOBRAMENTO', lastDatePrior: '01/10/2026' },
        { factor: '0,1', label: 'GRUPAMENTO', lastDatePrior: '02/10/2026' },
        { factor: '10', label: 'BONIFICAÇÃO', lastDatePrior: '03/10/2026' },
        { factor: '0,5', label: 'DESDOBRAMENTO', lastDatePrior: '04/10/2026' },
        { factor: '2', label: 'OUTRO', lastDatePrior: '05/10/2026' },
      ],
    },
  ],
};

export { envWith, mocks };
