import { computed, state } from '@markless/core';

export default function Card({ name }: { readonly name: string }) @{
	let title = state('Dr');
	let first = state('nothing');
	let later = state('nothing');
	const greeting = computed(() => `${title} ${name}`);
	const length = computed(() => greeting.length);

	<p attach={() => {
		first = greeting;
		void (async () => {
			await Promise.resolve();
			title = 'Prof';
			later = `${greeting}, ${length}`;
		})();
	}}>{first} / {later}</p>
}
