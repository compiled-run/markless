import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

// The drums follow the two dots beside the line, so they stay in step with the falling arrows.
const drum = (dot: string, name: string) =>
	(['start', 'iteration'] as const).map((at) => ({ control: '.mat .lanes', fx: `reading-tsui-steps-6-${name}`, take: 'a', volume: 0.8, when: { animation: [dot], at }, motionOnly: true }) as const);

export default {
	page: '/start/reading-tsui',
	sounds: [
		{ control: '.stage[data-part] .hit.clear', ui: THINGS.webButton },
		{ control: '.stage[data-part] .hit.reload', ui: THINGS.paperTap },
		{ control: '.stencil .scene:not([data-move="rest"])', fx: 'start-reading-tsui-stencil-sheet', take: 'b', when: { attribute: 'data-move' }, check: { keys: { on: 'figure.stencil .control.next', press: ['Enter'] } } },
		{ control: '.pumping button', silent: true },
		{ control: '.pumping [aria-label="Pump"].down', fx: 'reading-tsui-cool-2-stroke', take: 'a', when: { attribute: 'class' } },
		{ control: '.pumping [aria-label="Pump"].stroke', fx: 'reading-tsui-cool-2-stroke', take: 'a', when: { attribute: 'class', every: true }, check: { keys: { on: '.pumping [aria-label="Pump"]', press: ['Enter'] } } },
		{ control: '.pumping.hiss', fx: 'reading-tsui-cool-2-raspberry', take: 'a', when: { attribute: 'class' } },
		{ control: ".pumping[style*='100']", fx: 'reading-tsui-value-2-on', take: 'a', when: { attribute: 'style', after: 590, afterReduced: 0 } },
		{ control: '.mat button', silent: true },
		...drum('mat-boom', 'kick'),
		...drum('mat-clap', 'snare'),
		{ control: ".mat:not([data-act='fall'])", fx: 'reading-tsui-mat-2-slap', take: 'a', when: { attribute: 'data-beat', after: 40, afterReduced: 0 } },
		{ control: ".mat[data-act='fall']", fx: 'reading-tsui-mat-2-fall', take: 'a', when: { attribute: 'data-beat' } },
		{ control: ".mat[data-act='leap']", fx: 'reading-tsui-steps-6-crash', take: 'a', when: { attribute: 'data-act' } },
		{ control: '.mat.won', fx: 'start-reading-tsui-dance-cheer', take: 'a', when: { attribute: 'class' } },
		{ control: '.mat.lost', fx: 'reading-tsui-mat-2-aww', take: 'a', when: { attribute: 'class' } },
		{ control: '.step[data-code-step][data-done=""]', fx: 'start-try-tick', take: 'a', when: { attribute: 'data-done' } },
		{
			control: '.code-block[data-code-edited][data-code="error"]',
			fx: 'error',
			take: 'f',
			when: { attribute: 'data-code' },
		},
	],
} satisfies PageSounds;
