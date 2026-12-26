import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { late, quick } from '../src/slow.ts';

// The page's own controls sit inside its @try and change only its query, as a list's filters do.
export default function Chooser({ url }: PageProps) @{
	const pick = new URLSearchParams(url.search).get('pick') ?? 'none';
	const wait = new URLSearchParams(url.search).get('wait') ?? 'quick';
	const data = computed(async () => (wait === 'late' ? late() : quick(pick)));

	<main data-page="chooser">
		<h1>chooser</h1>
		@try {
			<form data-filters>
				<p data-answer>{data.text}</p>
				<a data-pick="a" href={`/chooser?wait=${wait}&pick=a`}>{'pick a'}</a>
				<a data-pick="b" href={`/chooser?wait=${wait}&pick=b`}>{'pick b'}</a>
			</form>
		} @pending {
			<p data-pending>pending</p>
		}
	</main>
}
