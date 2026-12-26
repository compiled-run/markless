import { computed } from '@markless/core';
import { answer } from '../matched-values/gates.ts';

export function SelectDerived() @{
	const sizes = computed(async () => answer('sizes', ['s', 'm']));
	const first = computed(() => sizes[0]!);

	@try {
		<div>
			<select data-size value={first}>
				<option>s</option>
				<option>m</option>
			</select>
			<p data-first>{first}</p>
		</div>
	} @pending {
		<p data-fallback>Loading</p>
	}
}
