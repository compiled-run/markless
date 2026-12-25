import { computed } from '@markless/core';
import { Kept, orders, Plain } from '../components/orders.tsrx';

export default function Orders() @{
	const list = orders();
	const first = computed(() => list.kept[0]);
	<main data-page="orders">
		<Plain />
		<Kept />
		@try {
			<div>
				<p data-summary>{list.summary}</p>
				<p data-first>{first}</p>
				<p data-joined>{list.kept.join('+')}</p>
			</div>
		} @pending {
			<p>wait</p>
		}
		<button type="button" data-drop onClick={() => list.drop('a')}>drop</button>
	</main>
}
