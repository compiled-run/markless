import type { PageProps } from '@markless/router';

export default function JobPage({ params }: PageProps<{ id: string }>) @{
	<main>
		<h1>Job {params.id}</h1>
	</main>
}
