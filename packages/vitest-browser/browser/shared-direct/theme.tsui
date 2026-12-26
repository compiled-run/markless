import { computed, shared, state } from '@markless/core';

export const theme = shared(() => {
	const value = state({ name: 'paper', marks: [] as string[] });
	const loud = computed(() => value.name.toUpperCase());
	return {
		...value,
		loud,
		mark(next: string) {
			value.marks.push(next);
		},
	};
});

export const desk = shared(
	() => {
		const value = state({ name: 'oak' });
		return value;
	},
	{ scope: 'container' },
);

export default function Flip() @{
	<p>
		<button type="button" data-flip onClick={() => (theme.name = theme.name === 'paper' ? 'ink' : 'paper')}>Flip</button>
		<button type="button" data-mark onClick={() => theme.mark('x')}>Mark</button>
		<button type="button" data-swap onClick={() => (desk.name = desk.name === 'oak' ? 'pine' : 'oak')}>Swap</button>
	</p>
}
