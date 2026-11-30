import { computed } from '@markless/core';
import { answer } from '../matched-values/gates.ts';

export function SelectOnly() @{
	const sizes = computed(async () => answer('sizes', ['s', 'm', 'l']));
	const preferred = computed(() => sizes[1]!);

	@try {
		<select data-size value={preferred}>
			<option>s</option>
			<option>m</option>
			<option>l</option>
		</select>
	} @pending {
		<p data-fallback>Loading</p>
	}
}
