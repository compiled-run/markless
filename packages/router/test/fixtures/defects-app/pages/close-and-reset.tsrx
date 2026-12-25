import { computed, state } from '@markless/core';
import { Mark } from '../src/mark.tsrx';

/** One handler closes the outer `@if` and puts back the state the inner one tests; the arm the inner one leaves holds a component. */
export default function CloseAndReset() @{
	const page = computed(async () => ({ title: 'Tags' }));
	let open = state(false);
	let mode = state<'choose' | 'create'>('choose');
	const close = () => {
		open = false;
		mode = 'choose';
	};
	const back = () => {
		mode = 'choose';
		open = false;
	};

	@try {
		<main>
			<h1>{page.title}</h1>
			<button type="button" data-reset-open="" onClick={() => (open = true)}>Open</button>
			@if (open) {
				<div data-reset-dialog="">
					@if (mode === 'choose') { <button type="button" data-reset-create="" onClick={() => (mode = 'create')}>Create</button> }
					@if (mode === 'create') { <button type="button" data-reset-save="" onClick={close}><Mark /> Save</button> }
					<button type="button" data-reset-cancel="" onClick={back}>Cancel</button>
				</div>
			}
		</main>
	} @pending { <p>Loading</p> }
}
