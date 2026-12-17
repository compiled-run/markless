import { computed } from '@markless/core';
import { loadForecast } from '../lib/forecast.ts';

export default function Forecast() @{
	const forecast = computed(async () => loadForecast());

	<main data-page="forecast">
		@try {
			<p data-degrees>{forecast.degrees}</p>
		} @pending {
			<p data-pending>loading</p>
		}
	</main>
}
