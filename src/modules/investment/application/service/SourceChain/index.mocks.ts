import { gateWith, NOW, spies, usage } from '../MarketDataGate/index.mocks';
import { SourceChain } from './index';

const setup = new SourceChain(gateWith(), spies as never);

export { gateWith, NOW, setup, spies, usage };
