// What the terminal prints for each of the three ways the CLI page runs npm create markless.
import { ASKING, COMMAND, DONE, FLAGS } from '../cli/session.ts';

export type Tone = 'cmd' | 'more' | 'out' | 'ok' | 'bad';
export type Line = { readonly text: string; readonly tone: Tone };
export type Run = 'bare' | 'flags' | 'nodash';

/** What npm 12 prints when it meets a flag it does not know and the CLI never starts. */
export const NPM_REFUSES = ['npm error code EUNKNOWNCONFIG', 'npm error Unknown cli flag:', 'npm error   - --starter'];

const out = (lines: readonly string[], tone: Tone = 'out'): Line[] => lines.map((text) => ({ text, tone }));

export const RUNS: Record<Run, { readonly label: string; readonly dash: boolean; readonly said: string; readonly lines: readonly Line[] }> = {
	bare: {
		label: 'No flags',
		dash: false,
		said: 'No flags: the CLI asks What are you building today? and waits for an answer.',
		lines: [{ text: COMMAND, tone: 'cmd' }, ...out(ASKING)],
	},
	flags: {
		label: 'Flags after',
		dash: true,
		said: 'Flags after --: the CLI asks nothing and prints Created my-app, then Markless app ready.',
		lines: [
			{ text: COMMAND + ' \\', tone: 'cmd' },
			{ text: '  -- ' + FLAGS, tone: 'more' },
			...DONE.map((text): Line => ({ text, tone: text.includes('Created') || text.includes('ready') ? 'ok' : 'out' })),
		],
	},
	nodash: {
		label: 'Flags, no',
		dash: true,
		said: 'Flags with no --: npm takes the flags for itself, stops with Unknown cli flag: --starter, and the CLI never runs.',
		lines: [{ text: COMMAND + ' \\', tone: 'cmd' }, { text: '  ' + FLAGS, tone: 'more' }, ...out(NPM_REFUSES, 'bad')],
	},
};

export const ORDER: readonly Run[] = ['bare', 'flags', 'nodash'];
