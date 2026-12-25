// The two source files, what `pnpm build` makes of them, the one state the figure is in, and the sentence the live region speaks after each change.
export type File = 'profile' | 'product';

/** Before the build, after it, or after it with one file's rule and card picked. */
export type View = 'source' | 'built' | File;

export type Action = 'build' | 'escape' | File;

/** The class Markless adds to each file's elements and rules, as the compiler made it for that file's path. */
export type Scopes = Readonly<Record<File, string>>;

export const FILES = {
	profile: { path: 'src/profile.tsrx', tab: 'profile.tsrx', colour: 'gold', card: 'profile card' },
	product: { path: 'src/product.tsrx', tab: 'product.tsrx', colour: 'plum', card: 'product card' },
} as const;

/** The stylesheet a real build of these two files wrote, and the order it wrote their rules in. */
export const SHEET = 'assets/route_index-Qq4kcDmf.css';
export const ORDER: readonly File[] = ['product', 'profile'];

/** The last line `pnpm build` printed. */
export const DONE = '✓ built in 757ms';

/** One file's rule as the build wrote it, cut where the added class starts and ends. */
export function builtRule(file: File, scopes: Scopes): readonly [string, string, string] {
	return ['.card', '.' + scopes[file], `{background:${FILES[file].colour}}`];
}

export function next(view: View, action: Action): View {
	if (action === 'build') return 'built';
	if (action === 'escape') return view === 'profile' || view === 'product' ? 'built' : 'source';
	if (view === 'source') return 'source';
	return view === action ? 'built' : action;
}

export function describe(view: View, scopes: Scopes): string {
	if (view === 'source') return 'Back before the build. Both files say .card, and the built stylesheet is empty.';
	if (view === 'built') {
		return `Built. The rule from profile.tsrx is now .card.${scopes.profile} and colours only the profile card; the rule from product.tsrx is now .card.${scopes.product} and colours only the product card.`;
	}
	const { tab, card } = FILES[view];
	return `The rule .card.${scopes[view]} came from ${tab}. It styles only the ${card}, whose class is card ${scopes[view]}.`;
}
