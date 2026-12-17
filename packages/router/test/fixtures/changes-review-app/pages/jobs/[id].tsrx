import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { loadJob } from '../../lib/load.ts';

// The owner check the router's pages guide shows: the page body reads the loaded record and redirects anyone else.
export default function Job({ params, http }: PageProps<{ id: string }>) @{
	const job = computed(async () => loadJob(params.id));
	const viewer = /(?:^|; )user=([\w-]+)/.exec(http.request.headers.get('cookie') ?? '')?.[1];
	if (job.owner !== viewer) {
		http.response.status = 303;
		http.response.headers.set('location', '/');
	}

	@try {
		<p data-notes>{job.notes}</p>
	} @pending {
		<p data-pending>loading</p>
	}
}
