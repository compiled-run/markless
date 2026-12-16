import { Link } from '@markless/router';
import { jobStateLabels } from '../../lib/jobs/states.ts';
import { jobStates } from '../../lib/jobs/jobs.ts';
import type { FilterOptions } from '../../lib/jobs/load-filter-options.ts';
import FilterSelect, { type FilterChoice } from '../filter-select.tsrx';

type JobFiltersProps = {
	readonly options: FilterOptions;
	readonly state: string;
	readonly trade: string;
	readonly siteId: string;
};

export default function JobFilters({ options, state, trade, siteId }: JobFiltersProps) @{
	<form class="filters" method="get" action="/">
		<style>
			.filters {
				display: flex;
				flex-wrap: wrap;
				align-items: end;
				gap: 12px;
				margin-bottom: 16px;
			}
		</style>

		<FilterSelect name="state" label="State" choices={stateChoices()} chosen={state} />
		<FilterSelect name="trade" label="Trade" choices={tradeChoices(options)} chosen={trade} />
		<FilterSelect name="siteId" label="Site" choices={siteChoices(options)} chosen={siteId} />
		<button type="submit">Show jobs</button>
		<Link href="/">Clear filters</Link>
	</form>
}

const anyChoice: FilterChoice = { value: '', label: 'Any' };

function stateChoices(): FilterChoice[] {
	const states = jobStates.map((value) => ({ value, label: jobStateLabels[value] }));
	return [anyChoice, ...states];
}

function tradeChoices(options: FilterOptions): FilterChoice[] {
	const trades = options.trades.map((trade) => ({ value: trade, label: trade }));
	return [anyChoice, ...trades];
}

function siteChoices(options: FilterOptions): FilterChoice[] {
	const sites = options.sites.map((site) => ({ value: String(site.id), label: site.name }));
	return [anyChoice, ...sites];
}
