import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/how-it-works/lazy-chunks',
	sounds: [
		{ control: '.anatomy:has(.thumb) .stage', ui: THINGS.mouseClick, keys: ['s', 'S'] },
		// The bookshop: a book slides off the shelf, lands on the stand and its label is stamped; turning it in the hand is silent.
		{ control: '.book-nook .book', silent: true },
		{ control: '.book-nook li[data-held="true"]', fx: 'data2-book-pull', take: 'a', when: { attribute: 'data-held' }, check: { press: '.book-nook .book' } },
		{ control: '.book-nook li[data-held="true"]', fx: 'how-it-works-lazy-chunks-book-land', take: 'a', when: { attribute: 'data-held', after: 420, afterReduced: 0 }, check: { press: '.book-nook .book' } },
		{ control: '.book-nook small[data-ran="true"]', fx: 'stamp-done', take: 'b', when: { attribute: 'data-ran' }, check: { press: '.book-nook .book' } },
		// The brightness screen's slider is a game menu control: a notched knob tick on every step.
		{ control: '.brightness input[type="range"]', ui: 'hi75-knob', volume: 0.4, steps: true },
	],
} satisfies PageSounds;
