import { computed, state } from '@markless/core';

function Badge({ tab }: { tab: string }) @{
	<em data-badge>{tab}</em>
}

export function SameFileProp() @{
	let tab = state('photos');
	const title = computed(() => `Notes for ${tab}`);

	<main>
		<p data-title>{title}</p>
		<Badge tab="fixed" />
	</main>
}
