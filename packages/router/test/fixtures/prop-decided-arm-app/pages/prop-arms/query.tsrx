import { computed } from '@markless/core';
import { Link, type PageProps } from '@markless/router';
import { Middle } from '../../components/middle.tsrx';
import { CounterPanel, IconPanel } from '../../components/panels.tsrx';

export default function Query({ url }: PageProps) @{
	const view = computed(() => url.searchParams.get('view') ?? '');
	<main>
		<nav>
			<Link href="/prop-arms/query?view=open">open</Link>
			<Link href="/prop-arms/query?view=closed">closed</Link>
		</nav>
		<IconPanel open={view === 'open'} label="query" />
		<CounterPanel open={view === 'open'} label="query" />
		<Middle open={view === 'open'} label="query-middle" />
	</main>
}
