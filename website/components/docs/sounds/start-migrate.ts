import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/start/migrate',
	sounds: [
		{ control: '.anatomy input.line-in', ui: THINGS.terminalKey, keys: ['Enter', ' ', 'ArrowUp', 'ArrowDown', 'Backspace', 'Tab'] },
		{ control: '.scene[data-listed][data-check="red"]', fx: 'start-migrate-report-cross', take: 'a', when: { attribute: 'data-check' } },
		{ control: '.scene[data-listed][data-check="green"]', fx: 'start-migrate-report-tick', take: 'a', when: { attribute: 'data-check' } },
		{ control: '.scene[data-listed][data-live="yes"]', fx: 'start-migrate-report-live', take: 'a', when: { attribute: 'data-live' } },
	],
} satisfies PageSounds;
