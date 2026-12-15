import type { PageProps } from '@markless/router';

export default function Cookie({ http }: PageProps) @{
	const signedIn = http.request.headers.get('cookie')?.includes('session=') === true;

	<main data-page="visitor-cookie">
		<p>{signedIn ? 'Welcome back' : 'Sign in'}</p>
	</main>
}
