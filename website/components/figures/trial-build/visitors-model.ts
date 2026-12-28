// "Why it is caught": one line, `let cart = state(0)`, and two visitors' phones. Inside the component each phone keeps its own cart; lifted above it the build stops, and the phones show in pencil the one shared cart that would have shipped.
export type Place = 'top' | 'body';
export type Beat = 'rest' | 'odd' | 'even';
export type Changed = 'none' | 'line' | 'a' | 'b';

export const START_CARTS = [2, 1] as const;

export interface View {
	readonly place: Place;
	/** Each visitor's own cart, as built with the line inside the component. */
	readonly carts: readonly [number, number];
	/** Bags added while the line sits above the component: only the pencil "would have" cart counts them. */
	readonly extra: number;
	/** The number each phone showed before the last press on it, drawn crossed out, or ''. */
	readonly olds: readonly [string, string];
	readonly changed: Changed;
	readonly beat: Beat;
}

export const START: View = { place: 'body', carts: START_CARTS, extra: 0, olds: ['', ''], changed: 'none', beat: 'rest' };

const flip = (beat: Beat): Beat => (beat === 'odd' ? 'even' : 'odd');
const MAX = 99;

/** Up there one value would be shared by every visitor: both phones would show every bag either one added. */
export const shared = (view: View) => Math.min(MAX, view.carts[0] + view.carts[1] + view.extra);
export const verdictOf = (place: Place) => (place === 'body' ? 'built' : 'stopped');

/** Moving the line runs the build again; a pencil cart starts from what both visitors had added, and is thrown away when the line goes back. */
export function place(view: View, to: Place): View {
	if (to === view.place) return view;
	return { ...view, place: to, extra: 0, olds: ['', ''], changed: 'line', beat: flip(view.beat) };
}

/** Add a bag on one phone. Inside the component only that phone's cart moves; above it, the shared pencil cart moves on both. */
export function add(view: View, who: 0 | 1): View {
	const changed = who === 0 ? 'a' : 'b';
	if (view.place === 'top') {
		if (shared(view) >= MAX) return view;
		return { ...view, extra: view.extra + 1, changed, beat: flip(view.beat) };
	}
	if (view.carts[who] >= MAX) return view;
	const carts: [number, number] = [view.carts[0], view.carts[1]];
	const olds: [string, string] = [view.olds[0], view.olds[1]];
	olds[who] = String(carts[who]);
	carts[who] += 1;
	return { ...view, carts, olds, changed, beat: flip(view.beat) };
}

const name = (who: 0 | 1) => (who === 0 ? 'The first visitor' : 'The second visitor');

export function describe(view: View): string {
	if (view.changed === 'line' && view.place === 'top')
		return `The line is above the component, and the build stopped. Up there both visitors would share one cart, so both phones would show ${shared(view)}.`;
	if (view.changed === 'line') return `The line is inside the component, and the build ran. Each visitor has their own cart again: ${view.carts[0]} and ${view.carts[1]}.`;
	if (view.changed === 'none') return `Reset. The line is inside the component. The carts show ${view.carts[0]} and ${view.carts[1]}.`;
	const who = view.changed === 'a' ? 0 : 1;
	if (view.place === 'top') return `${name(who)} added a bag, and both phones would now show ${shared(view)}. This is what the stopped build kept from shipping.`;
	return `${name(who)} added a bag: their cart shows ${view.carts[who]}. The other phone still shows ${view.carts[who === 0 ? 1 : 0]}.`;
}

/** The place whose row is nearer to where a drag lets go. */
export const nearest = (y: number, rows: Record<Place, number>): Place => (Math.abs(rows.top - y) < Math.abs(rows.body - y) ? 'top' : 'body');
export const other = (p: Place): Place => (p === 'top' ? 'body' : 'top');
