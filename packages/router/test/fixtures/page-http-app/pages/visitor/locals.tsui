import type { PageProps } from '@markless/router';

export default function Locals({ http }: PageProps) @{
	const requestId = (http.locals as { requestId?: string }).requestId ?? 'none';

	<main data-page="visitor-locals">
		<p>{requestId}</p>
	</main>
}
