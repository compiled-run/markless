// "Move the line": where `let cart = state(0)` sits, what the build says about it, and the sentence the live region speaks.
export type Place = 'top' | 'body' | 'handler';
export type Verdict = 'stopped' | 'built';
export type Beat = 'rest' | 'odd' | 'even';

export const ORDER: readonly Place[] = ['top', 'body', 'handler'];
export const START_PLACE: Place = 'top';

/** Inside the component the build runs; above it or inside a handler it stops. */
export const verdictOf = (place: Place): Verdict => (place === 'body' ? 'built' : 'stopped');

export interface View {
	readonly place: Place;
	/** The verdict before the last move, drawn small and crossed out, or '' before any. */
	readonly past: Verdict | '';
	readonly beat: Beat;
}

export const START: View = { place: START_PLACE, past: '', beat: 'rest' };

const flip = (beat: Beat): Beat => (beat === 'odd' ? 'even' : 'odd');

/** Drop the line at `place`: the build runs again. Dropping it where it already is changes nothing. */
export function move(view: View, place: Place): View {
	if (place === view.place) return view;
	return { place, past: verdictOf(view.place), beat: flip(view.beat) };
}

/** One place up or down, stopping at the ends. */
export const step = (place: Place, by: 1 | -1): Place => ORDER[Math.min(ORDER.length - 1, Math.max(0, ORDER.indexOf(place) + by))]!;
/** A press without a drag moves to the next place, round to the top again. */
export const next = (place: Place): Place => ORDER[(ORDER.indexOf(place) + 1) % ORDER.length]!;

/** The place whose row is nearest to `y`, given each place's row y. */
export function nearest(y: number, rows: Record<Place, number>): Place {
	return ORDER.reduce((best, p) => (Math.abs(rows[p] - y) < Math.abs(rows[best] - y) ? p : best), ORDER[0]!);
}

export function describe(view: View): string {
	if (view.place === 'top') return 'The line is above the component. The build stopped: up there, one cart would be shared by every visitor.';
	if (view.place === 'handler') return 'The line is inside the handler. The build stopped: state is made next to the other variables, not in a handler.';
	return 'The line is inside the component. The build ran: each visitor gets their own cart.';
}

export const RESET = 'Reset. The line is back above the component, and the build stopped.';
