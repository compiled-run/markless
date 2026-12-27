import { computed, shared, state } from '@markless/core';

const order = shared(() => {
	const box = state({ note: '', count: 2 });
	const summary = computed(() => ({ note: box.note, total: { units: box.count } }));
	return {
		...box,
		summary,
		add() {
			box.count++;
			box.note = 'One more';
		},
	};
});

export default function OrderPage() @{
	const it = order();
	<section>
		<p data-units title={`${it.summary.total.units} units, ${it.summary.note === '' ? 'no note' : it.summary.note}`}>Order</p>
		@if (it.summary.note !== '') {
			<p role="status">{it.summary.note}</p>
		}
		<button type="button" onClick={() => it.add()}>Add</button>
	</section>
}
