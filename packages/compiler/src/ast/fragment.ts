import type { JSXChild, JSXFragment, Node } from '@markless/yuku/yuku';

/** The `<>…</>` an author could have written around these neighbours. */
export function fragmentAround(children: readonly Node[]): JSXFragment {
	const start = children[0]!.start;
	const end = children[children.length - 1]!.end;
	return {
		type: 'JSXFragment',
		start,
		end,
		openingFragment: { type: 'JSXOpeningFragment', start, end: start },
		children: children as JSXChild[],
		closingFragment: { type: 'JSXClosingFragment', start: end, end },
	};
}
