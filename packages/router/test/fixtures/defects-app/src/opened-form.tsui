import { computed, state } from '@markless/core';

export function Pick() @{
	let picked = state('nobody');
	<button type="button" data-pick={picked} onClick={() => (picked = 'Ada')}>{picked}</button>
}

/** What it shows waits for a value it loads. */
export function OpenedForm({ name }: { readonly name: string }) @{
	const people = computed(async () => ({ count: 2 }));
	<section data-form={name}>
		@try {
			<div>
				<p>{`${people.count} people`}</p>
				<Pick />
			</div>
		} @pending { <p>Loading</p> }
	</section>
}

export function FormBeside() @{
	let open = state(false);
	<div>
		<button type="button" data-toggle-beside="" onClick={() => (open = !open)}>Beside</button>
		@if (open) { <OpenedForm name="beside" /> }
	</div>
}
