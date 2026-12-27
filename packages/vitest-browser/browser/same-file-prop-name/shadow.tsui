import { computed, state } from '@markless/core';
import { answer } from '../matched-values/gates.ts';

function Badge({ tab }: { tab: string }) @{
	<i data-badge>{tab}</i>
}

export function Shadow() @{
	let tab = state('A');
	const label = computed(() => `label ${tab}`);
	const files = computed(async () => {
		const which = tab;
		return answer(`shadow:${which}`, { name: `files of ${which}` });
	});
	<section>
		<button type="button" data-pick-b onClick={() => (tab = 'B')}>B</button>
		<b data-label>{label}</b>
		@try {
			<div><p data-content>{files.name}</p><Badge tab={tab} /></div>
		} @pending { <p>Loading</p> }
	</section>
}
