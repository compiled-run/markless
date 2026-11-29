import { computed } from '@markless/core';
import Presser from '../components/presser.tsrx';

export default function AsyncChild() @{
	const me = computed(async () => ({ name: 'Kody', imageKey: 'k' as string | null }));
	<main>
		@try {
			<div>
				<p>{me.name}</p>
				@if (me.imageKey) {
					<Presser />
				}
			</div>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
