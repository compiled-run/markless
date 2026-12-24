import { computed } from '@markless/core';
import { Box, Choice } from './family.tsrx';

function Choices({ items }: { readonly items: ReadonlyArray<{ id: string; label: string }> }) @{
	const shown = computed(() => items.filter((item) => item.label !== ''));
	<Box>
		@for (const item of shown; key item.id) {
			<Choice value={item.id} label={item.label} />
		}
	</Box>
}

export default function Panel({ items }: { readonly items: ReadonlyArray<{ id: string; label: string }> }) @{
	<section><Choices items={items} /></section>
}
