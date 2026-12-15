import { TradeList } from '../lib/trades.ts';
import { reply } from '../lib/validate.ts';
import { listTrades } from '../server/trades.ts';

export default async function list() {
	return reply(TradeList, await listTrades());
}
