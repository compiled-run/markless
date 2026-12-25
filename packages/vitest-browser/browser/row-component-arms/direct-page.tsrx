import { computed, state } from '@markless/core';
import Action from './action.tsrx';

export default function DirectPage() @{
	let version = state(0);
	const loaded = computed(async () => {
		const seen = version;
		await Promise.resolve();
		return { form: { path: '/a', fields: { id: `a${seen}` } } };
	});

	<main>
		<button type="button" data-bump onClick={() => version++}>Bump</button>
		@try {
			<Action form={loaded.form} consequence={null} />
		} @pending {
			<p>Loading</p>
		}
	</main>
}
