import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/start/new-app',
	sounds: [
		{ control: 'svg.scene[data-beat][data-made="yes"]', fx: 'start-new-app-create-folder', take: 'a', when: { attribute: 'data-made', after: 250, afterReduced: 0 } },
		// Each sheet lands at 80% of its 380 ms drop.
		{ control: 'svg.scene[data-made="yes"] .slip', fx: 'start-new-app-create-sheet', take: 'a', volume: 0.6, when: { animation: ['drop-a', 'drop-b'], at: 'start', after: 270 } },
		{ control: 'svg.scene[data-made="yes"] .slip[data-peek="yes"]', fx: 'start-new-app-create-peek', take: 'a', when: { attribute: 'data-peek' } },
		{ control: '.desk button.hit', ui: THINGS.webButton },
		{ control: '.anatomy input.line-in', ui: THINGS.terminalKey, keys: ['Enter', ' ', 'ArrowUp', 'ArrowDown', 'Backspace', 'Tab'] },
		{ control: '.step[data-code-step][data-done=""]', fx: 'start-try-tick', take: 'a', when: { attribute: 'data-done' } },
		{ control: '.sprout:is([style="--n:1"], [style="--n:2"], [style="--n:3"], [style="--n:4"], [style="--n:5"])', fx: 'start-new-app-sprout-grow', take: 'a', when: { attribute: 'style' }, check: { press: '.sprout button' } },
	],
} satisfies PageSounds;
