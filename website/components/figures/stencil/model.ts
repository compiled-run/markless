// The stencil figure's values: what each sheet says was written, the result the braces show, the order of the pile under the card, and what the live region says.
export const SHEETS = [
	{ lines: ['name'], result: 'Ada' },
	{ lines: ['guests.length'], result: '2' },
	{ lines: ['name.toUpperCase()'], result: 'ADA' },
	{ lines: ["name + '!'"], result: 'Ada!' },
] as const;
export const WORD = 'Result';
/** The ways a sheet can change, for the variants page; the reading page uses the stack. */
export const MOTIONS = ['stack', 'flip', 'pull', 'rewrite', 'fan'] as const;
export type Motion = (typeof MOTIONS)[number];
/** How long one change takes in each motion, in milliseconds. */
export const DURATION: Record<Motion, number> = { stack: 420, flip: 460, pull: 520, rewrite: 620, fan: 600 };
/** A press this soon after the last accepted one is ignored: the move lands first. */
export const gapOf = (motion: Motion) => DURATION[motion] + 20;
export const MOVE = gapOf('stack');

export type Beat = 'rest' | 'odd' | 'even';
export type Direction = 'next' | 'prev';

/** The sheet on top of the pile, the way the last move went, the beat that restarts its motion, and when it started. */
export interface View {
	readonly top: number;
	readonly dir: Direction;
	readonly beat: Beat;
	readonly at: number;
}

export const START: View = { top: 0, dir: 'next', beat: 'rest', at: -1e9 };

const wrap = (i: number) => (i + SHEETS.length) % SHEETS.length;

/** Next sends the top sheet to the back of the pile; previous brings the back sheet round to the top. A press while the pile is still moving changes nothing. */
export function step(view: View, by: 1 | -1, now: number, gap = MOVE): View {
	if (now - view.at < gap) return view;
	return { top: wrap(view.top + by), dir: by === 1 ? 'next' : 'prev', beat: view.beat === 'odd' ? 'even' : 'odd', at: now };
}

/** The sheet that just went to the back (next) or the one that was on top before (previous): it stays drawn while the pile settles. */
export const leaving = (view: View) => wrap(view.top - (view.dir === 'next' ? 1 : -1));

/** Which move is playing, as the scene's `data-move`: the beat alternates so each accepted press restarts it once. */
export const moveOf = (view: View) => (view.beat === 'rest' ? 'rest' : `${view.dir}-${view.beat}`);

/** The sheet `depth` places behind the top one. */
export const behind = (view: View, depth: number) => wrap(view.top + depth);

export const written = (slot: number) => SHEETS[slot]!.lines.join(' ');

export const describe = (view: View) =>
	`The braces now hold ${written(view.top)}, and show its result: ${SHEETS[view.top]!.result}. The card and its braces stayed put.`;

export const REFUSE = 'The card does not move. Its word and braces are fixed; use the arrows or press the pile instead.';
