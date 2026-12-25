import { state } from '@markless/core';
import Side from './side.tsrx';

export default function Page() @{
	let isOpen = state(true);
	let tab = state({ kind: 'file', path: 'src/one.ts' } as { readonly kind: 'files' } | { readonly kind: 'file'; readonly path: string } | null);

	<main>
		<button type="button" onClick={() => { isOpen = !isOpen; }}>Panel</button>
		@if (isOpen) {
			<Side origin="https://example.test" tab={tab} onOpen={(next) => { tab = next; }} />
		}
	</main>
}
