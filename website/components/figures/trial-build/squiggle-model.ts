// "The squiggle": two lines of a component, each a mistake the build stops on, and the terminal's count of what is left. Pressing a line rewrites it to its fix; pressing it again puts the mistake back.
export type Beat = 'rest' | 'odd' | 'even';

/** Each mistake as written and as fixed: the part both share, then the part the pen rewrites. */
export const MISTAKES = [
	{ prefix: 'let n = ', wrong: '0;', right: 'state(0);', why: 'a plain let that a handler changes' },
	{ prefix: 'let c = state(', wrong: 'new Cart());', right: '{ bags: 0 });', why: 'an instance of your own class in state' },
] as const;

export interface View {
	readonly fixed: readonly [boolean, boolean];
	/** The line the last press rewrote, or -1. */
	readonly changed: -1 | 0 | 1;
	/** The verdict before the last press, drawn small and crossed out, or ''. */
	readonly past: Verdict | '';
	readonly beat: Beat;
	/** Restarts the terminal's shake when it is pressed with mistakes left. */
	readonly shake: Beat;
}

export type Verdict = 'two' | 'one' | 'built';

export const START: View = { fixed: [false, false], changed: -1, past: '', beat: 'rest', shake: 'rest' };

const flip = (beat: Beat): Beat => (beat === 'odd' ? 'even' : 'odd');

export const left = (view: View) => view.fixed.filter((f) => !f).length;
export const verdictOf = (view: View): Verdict => (left(view) === 2 ? 'two' : left(view) === 1 ? 'one' : 'built');

/** Press a line: the pen rewrites it to its fix, or back to the mistake, and the build runs again. */
export function press(view: View, i: 0 | 1): View {
	const fixed: [boolean, boolean] = [view.fixed[0], view.fixed[1]];
	fixed[i] = !fixed[i];
	return { ...view, fixed, changed: i, past: verdictOf(view), beat: flip(view.beat) };
}

/** Pressing the terminal while mistakes are left shakes it; with none left it does nothing. */
export const poke = (view: View): View => (left(view) === 0 ? view : { ...view, shake: flip(view.shake) });

const shown = (i: 0 | 1, fixed: boolean) => (MISTAKES[i].prefix + (fixed ? MISTAKES[i].right : MISTAKES[i].wrong)).replace(/;$/, '');

export function describe(view: View): string {
	if (view.changed === -1) return 'Reset. Both mistakes are back, and the build stopped with 2 mistakes.';
	const i = view.changed;
	const n = left(view);
	const rest = n === 0 ? 'No mistakes left: the build ran.' : `The build stopped with ${n} ${n === 1 ? 'mistake' : 'mistakes'}.`;
	if (view.fixed[i]) return `Fixed: the line now reads ${shown(i, true)}. ${rest}`;
	return `Put the mistake back: the line reads ${shown(i, false)}, ${MISTAKES[i].why}. ${rest}`;
}

export const POKED = (view: View) => `The build is still stopped: ${left(view) === 1 ? 'one line is' : 'two lines are'} marked. Press a marked line to fix it.`;
