import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadJob } from '../../lib/load.ts';

export default function Job({ params }: PageProps<{ id: string }>) @{
	const job = computed(async () => loadJob(params.id));

	<main data-page="job">
		@try {
			<p data-job>{job.title}: {job.total}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
