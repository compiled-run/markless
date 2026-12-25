import { computed, state } from '@markless/core';
import { Mark } from '../src/mark.tsrx';

/** The closed `@if` holds a `@try`, and in it an `@if` with a `!` test shows a component. */
export function Dialog() @{
	const page = computed(async () => ({ view: { archived: false, name: 'Teapot' } }));
	let open = state(true);

	@if (open) {
		<div data-loaded-dialog="">
			@try {
				<div>
					@if (!page.view.archived) { <b><Mark />live</b> }
					<p>{page.view.name}</p>
				</div>
			} @pending { <span>Loading</span> }
			<button type="button" data-loaded-close="" onClick={() => (open = false)}>Close</button>
		</div>
	}
}

export default function CloseWithLoadedIf() @{
	<main><Dialog /></main>
}
