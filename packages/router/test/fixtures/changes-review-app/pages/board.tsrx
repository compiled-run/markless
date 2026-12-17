import { computed } from '@markless/core';
import { loadPayroll } from '../lib/load.ts';

export default function Board() @{
	const payroll = computed(async () => loadPayroll());

	<main data-page="board">
		@try {
			<p data-total>{payroll.total}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
