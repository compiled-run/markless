import { state } from '@markless/core';
import { Link, navigate, type PageProps } from '@markless/router';
import Shell from '../src/shell.tsrx';
import { saved, serve } from '../src/served.ts';

export default function Home({ url }: PageProps) @{
	const n = serve('home');
	const kept = saved();
	const q = url.searchParams.get('q') ?? '';
	let taps = state(0);
	let sent = state(0);

	<Shell>
		<main data-page="home">
			<p data-served>{n}</p>
			<p data-saved>{kept}</p>
			<p data-sent>{sent}</p>
			<div style="position: fixed; top: 0; right: 0">
				<Link href="/" data-link>Link</Link>
				<a href="/" data-plain>Plain</a>
				<a href="" data-empty-href>This address</a>
				<a href="#" data-hash-empty>#</a>
				<a href="#top" data-hash-top>#top</a>
				<a href="#spot" data-hash>#spot</a>
				<Link href="/other" data-other>Other</Link>
				<Link href="/slow" data-slow>Slow</Link>
				<Link href="/built" data-built>Built</Link>
				<button type="button" data-go onClick={() => navigate(location.pathname + location.search)}>navigate()</button>
				<button type="button" data-stay onClick={() => navigate(location.pathname + location.search, { scroll: false })}>navigate(), here</button>
				<button type="button" data-save onClick={async () => {
					sent++;
					await fetch('/api/save', { method: 'POST' });
				}}>Save</button>
				<button type="button" data-tap onClick={() => taps++}>{`taps ${taps}`}</button>
				<form action="/" data-form>
					<input type="hidden" name="q" value={q} />
					<button data-find>Find</button>
				</form>
			</div>
			<input aria-label="Name" value="served" data-field />
			<details data-details><summary>More</summary>text</details>
			<div style="height: 1500px"></div>
			<h2 id="spot">Spot</h2>
			<div style="height: 1500px"></div>
		</main>
	</Shell>
}
