import { getJson } from './read-json.ts';
import { type Site, SiteList } from './sites.ts';
import { TradeList } from './trades.ts';

export type FilterOptions = {
	readonly sites: Site[];
	readonly trades: string[];
};

export async function loadFilterOptions(): Promise<FilterOptions> {
	if (import.meta.env.SSR) {
		const { listSites } = await import('../server/sites.ts');
		const { listTrades } = await import('../server/trades.ts');
		return { sites: await listSites(), trades: await listTrades() };
	}
	const [sites, trades] = await Promise.all([
		getJson('/api/sites', SiteList),
		getJson('/api/trades', TradeList),
	]);
	return { sites, trades };
}
