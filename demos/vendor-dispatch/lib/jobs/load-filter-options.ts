import * as v from 'valibot';
import { getJson } from '../read-json.ts';
import { ListSitesQuery, type Site, SiteList } from '../sites.ts';
import { type Trade, trades } from '../trades.ts';

export type FilterOptions = {
	readonly sites: Site[];
	readonly trades: readonly Trade[];
};

export async function loadFilterOptions(): Promise<FilterOptions> {
	if (import.meta.env.SSR) {
		const { listSites } = await import('../../server/sites.ts');
		const { plainly } = await import('../../server/errors.ts');
		const { sites } = await plainly(() => listSites(v.parse(ListSitesQuery, {})));
		return { sites, trades };
	}
	const { sites } = await getJson('/api/sites', SiteList);
	return { sites, trades };
}
