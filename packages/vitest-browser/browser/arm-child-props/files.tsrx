import { computed } from '@markless/core';
import { foldersTo } from './folders.ts';

export default function Files({ origin, path }: { readonly origin: string; readonly path: string }) @{
	const crumbs = computed(() => foldersTo(path));
	const paths = computed(() => (path === '' ? [] : [path]));

	<div>
		@if (path !== '') {
			<nav aria-label="Path">
				@for (const crumb of crumbs; key crumb) {
					<span>{crumb}</span>
				}
				<b>{path}</b>
			</nav>
		}
		@for (const each of paths; key each) {
			<output data-origin={origin} attach={(node) => { node.textContent = `${origin}/${each}`; }}></output>
		}
	</div>
}
