import { computed, state } from '@markless/core';
import { answer } from '../matched-values/gates.ts';

const citiesOf: Record<string, string[]> = {
	Kenya: ['Nairobi', 'Mombasa', 'Kisumu'],
	Norway: ['Oslo', 'Bergen', 'Tromso'],
	Peru: ['Lima', 'Cusco', 'Arequipa'],
	Japan: ['Tokyo', 'Osaka', 'Kyoto'],
};

export function Places() @{
	const countries = computed(async () => answer('countries', Object.keys(citiesOf)));
	let pickedCountry = state('');
	let pickedCity = state('');
	const country = computed(() => pickedCountry || countries[0]!);
	const cities = computed(async () => answer(`cities:${country}`, citiesOf[country] ?? []));
	const city = computed(() => pickedCity || cities[0]!);

	@try {
		<form>
			<select
				data-country
				onChange={(event) => {
					pickedCountry = event.currentTarget.value;
					pickedCity = '';
				}}
			>
				@for (const name of countries; key name) {
					<option>{name}</option>
				}
			</select>
			<select data-city onChange={(event) => (pickedCity = event.currentTarget.value)}>
				@for (const name of cities; key name) {
					<option>{name}</option>
				}
			</select>
			<p data-selection>Selection: {city}, {country}</p>
		</form>
	} @pending {
		<p data-fallback>Loading</p>
	}
}
