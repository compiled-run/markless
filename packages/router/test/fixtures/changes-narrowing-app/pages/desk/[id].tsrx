import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import Tally from '../../components/tally.tsrx';
import { loadOwner } from '../../lib/desk.ts';
import { loadJob } from '../../lib/load.ts';

export default function Desk({ params }: PageProps<{ id: string }>) @{
	const job = computed(async () => loadJob(params.id));
	const headline = computed(async () => `${job.title} for ${await loadOwner(params.id)}`);

	<main data-page="desk">
		<Tally />
		@try {
			<>
				<p data-job>{job.title}: {job.total}</p>
				<p data-headline>{headline}</p>
			</>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
