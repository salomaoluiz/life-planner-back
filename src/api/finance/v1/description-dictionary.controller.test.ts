import { PATH_METADATA, VERSION_METADATA } from '@nestjs/common/constants';
import { Test } from '@nestjs/testing';

import { FinanceAPIModule } from '@api/finance/finance.module';
import { DescriptionDictionaryController } from '@api/finance/v1/description-dictionary.controller';
import { DescriptionDictionaryService } from '@api/finance/v1/description-dictionary.service';
import { FinanceEtagGuard } from '@api/finance/v1/finance-etag';
import { TransactionController } from '@api/finance/v1/transaction.controller';

const serviceMock = { get: jest.fn().mockResolvedValue({ entries: [], version: 1 }) };
const request = { user: { id: 'user-1' } } as never;

async function build() {
  const module = await Test.createTestingModule({
    controllers: [DescriptionDictionaryController],
    providers: [{ provide: DescriptionDictionaryService, useValue: serviceMock }],
  })
    .overrideGuard(FinanceEtagGuard)
    .useValue({ canActivate: () => true })
    .compile();

  return module.get(DescriptionDictionaryController);
}

it('SHOULD be served at /finance/transactions/description-dictionary under URI version 1', () => {
  expect(Reflect.getMetadata(PATH_METADATA, DescriptionDictionaryController)).toBe(
    'finance/transactions/description-dictionary',
  );
  expect(Reflect.getMetadata(VERSION_METADATA, DescriptionDictionaryController)).toBe('1');
});

it('SHOULD be registered before TransactionController so it is not read as :id', () => {
  const controllers: unknown[] = Reflect.getMetadata('controllers', FinanceAPIModule);

  expect(controllers.indexOf(DescriptionDictionaryController)).toBeGreaterThanOrEqual(0);
  expect(controllers.indexOf(DescriptionDictionaryController)).toBeLessThan(
    controllers.indexOf(TransactionController),
  );
});

it('SHOULD resolve the owners from the token only', async () => {
  const setup = await build();

  expect(await setup.get(request)).toEqual({ entries: [], version: 1 });
  expect(serviceMock.get).toHaveBeenCalledWith('user-1');
});
