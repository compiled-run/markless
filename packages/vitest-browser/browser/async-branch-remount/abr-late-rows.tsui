import { computed, state } from '@markless/core';

async function lookUp(id: number) {
	await new Promise((resolve) => setTimeout(resolve, 300));
	return `value ${id}`;
}

function Entry({ id }: { readonly id: number }) @{
	const value = computed(async () => await lookUp(id));

	@try {
		<li data-entry>{value}</li>
	} @pending {
		<li data-entry-wait>Wait</li>
	}
}

export default function LateRows() @{
	let ids = state<number[]>([]);

	<section>
		<button type="button" data-add onClick={() => (ids = [...ids, ids.length + 1])}>Add</button>
		<ul>
			@for (const id of ids; key id) {
				<Entry id={id} />
			}
		</ul>
	</section>
}
