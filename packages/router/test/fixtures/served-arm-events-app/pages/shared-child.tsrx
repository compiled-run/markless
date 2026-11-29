import { computed } from '@markless/core';
import { viewer } from '../components/viewer.tsrx';
import Presser from '../components/presser.tsrx';

export default function SharedChild() @{
	const data = computed(async () => ({ title: 'Kody' }));
	<main>
		@try {
			<div>
				<p>{data.title}</p>
				@if (viewer.signedIn) {
					<Presser />
				}
			</div>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
