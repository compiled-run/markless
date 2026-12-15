import { getJson } from './read-json.ts';
import { type Site, SiteList } from './sites.ts';
import { type Trade, trades } from './trades.ts';

export type FilterOptions = {
	readonly sites: Site[];
	readonly trades: readonly Trade[];
};

export async function loadFilterOptions(): Promise<FilterOptions> {
	if (import.meta.env.SSR) {
		const { listSites } = await import('../server/sites.ts');
		return { sites: await listSites(), trades };
	}
	return { sites: await getJson('/api/sites', SiteList), trades };
}
