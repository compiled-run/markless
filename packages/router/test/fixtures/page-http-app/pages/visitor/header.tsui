import type { PageProps } from '@markless/router';

export default function Header({ http }: PageProps) @{
	const language = http.request.headers.get('accept-language') ?? 'none';

	<main data-page="visitor-header">
		<p>{language}</p>
	</main>
}
