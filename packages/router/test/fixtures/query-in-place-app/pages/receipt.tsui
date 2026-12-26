import { navigate, type PageProps } from '@markless/router';

export default function Receipt({ url }: PageProps) @{
	const step = url.searchParams.get('step') ?? 'none';

	<main>
		<h1>{`Receipt ${step}`}</h1>
		<button type="button" data-next onClick={() => navigate('/receipt?step=2')}>Next</button>
	</main>
}
