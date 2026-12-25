import { computed } from '@markless/core';
import Files from './files.tsrx';

type Tab = { readonly kind: 'files' } | { readonly kind: 'file'; readonly path: string };

export default function Side({ origin, tab, onOpen }: { readonly origin: string; readonly tab: Tab | null; readonly onOpen: (tab: Tab) => void }) @{
	const kind = computed(() => tab?.kind ?? 'none');

	<aside>
		<button type="button" onClick={() => onOpen({ kind: 'files' })}>Files</button>
		<button type="button" onClick={() => onOpen({ kind: 'file', path: 'src/deep/one.ts' })}>One</button>
		@if (kind === 'none') {
			<p>Nothing open</p>
		} @else {
			<Files origin={origin} path={tab?.kind === 'file' ? tab.path : ''} />
		}
	</aside>
}
