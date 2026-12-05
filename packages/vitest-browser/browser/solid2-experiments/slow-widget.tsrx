import { computed } from '@markless/core';
import { later } from './later.ts';

export function SlowWidget() @{
	const reading = computed(async () => later('inner value', 400));

	@try {
		<p data-inner>{reading}</p>
	} @pending {
		<p data-inner-pending>Loading the widget</p>
	}
}
