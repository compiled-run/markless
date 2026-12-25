import { computed, shared, state } from '@markless/core';

export const foldState = shared(
	() => {
		const fold = state({ open: false, marks: ['kept'] as string[] });

		return {
			...fold,
			onChange: undefined as ((open: boolean) => void) | undefined,
			toggle() {
				fold.open = fold.open !== true;
				fold.onChange?.(fold.open);
			},
		};
	},
	{ scope: 'subtree' },
);

export function FoldRoot({ open = false, onChange, children }) @{
	const fold = foldState();
	fold.onChange = onChange;
	fold.open = open;

	<div data-fold ui-open={fold.open}>{children}</div>
}

export function FoldTrigger({ children }) @{
	const fold = foldState();

	<button type="button" data-fold-trigger onClick={() => fold.toggle()}>{children}</button>
}

export function FoldContent({ children }) @{
	const fold = foldState();

	<div data-fold-content hidden={fold.open !== true}>{children}</div>
}

export function FoldMark() @{
	const fold = foldState();
	const mark = computed(() => `${fold.marks.includes('kept') ? 'kept' : 'lost'} ${fold.open ? 'open' : 'shut'}`);

	<output data-fold-mark>{mark}</output>
}
