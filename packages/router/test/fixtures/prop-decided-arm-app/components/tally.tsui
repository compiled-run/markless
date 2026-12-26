import { shared, state, type Children } from '@markless/core';

export const tally = shared(
	() => {
		const own = state({ hits: 0 });
		return { ...own };
	},
	{ scope: 'subtree' },
);

export function TallyRoot({ children }: { readonly children?: Children }) @{
	const own = tally();
	<div data-tally={own.hits}>{children}</div>
}

export function TallyButton() @{
	const own = tally();
	<button type="button" data-hit onClick={() => (own.hits = own.hits + 1)}>{own.hits}</button>
}
