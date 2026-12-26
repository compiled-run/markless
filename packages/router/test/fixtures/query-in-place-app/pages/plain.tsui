import { Link, type PageProps } from '@markless/router';

export default function Plain({ url }: PageProps) @{
	const trade = url.searchParams.get('trade') ?? 'all';

	<main>
		<nav>
			<Link href="/plain?trade=plumbing">Plumbing</Link>
		</nav>
		<p data-trade>{trade}</p>
	</main>
}
