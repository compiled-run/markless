import type { PageProps } from '@markless/router';

export default function Search({ url }: PageProps) @{
	<main>
		<form data-search>
			<input name="q" value={url.searchParams.get('q') ?? ''} data-q />
			<input name="near" data-near />
			<button data-find>Find</button>
		</form>
		<p data-shown>{`looking for ${url.searchParams.get('q') ?? ''}`}</p>
	</main>
}
