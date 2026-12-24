import { state } from '@markless/core';

type Gate = { __answer?: Promise<string>; __stopped?: number };

export default function AttachAwaitsPage() @{
	let shown = state(false);
	let phase = state('idle');

	<main>
		<button type="button" data-toggle onClick={() => { shown = !shown; }}>Toggle</button>
		<section data-panel hidden={!shown}>
			@if (shown) {
				<i
					attach={async () => {
						phase = 'looking';
						phase = await (globalThis as Gate).__answer!;
						return () => { (globalThis as Gate).__stopped = ((globalThis as Gate).__stopped ?? 0) + 1; };
					}}
				></i>
			}
			@if (phase === 'looking') {
				<p data-phase>Looking</p>
			} @else {
				<p data-phase>{phase}</p>
			}
		</section>
	</main>
}
