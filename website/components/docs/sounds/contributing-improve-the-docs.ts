import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/contributing/improve-the-docs',
	sounds: [
		{ control: '.tree :is(.folder, .file)', ui: THINGS.mouseClick },
		{ control: '.margin-notes .press .ink-button', ui: THINGS.mediaButton },
		// The knight cross-fades onto its new square over 260 ms.
		{ control: '.toy .scene:has(.k-from)', fx: 'contributing-improve-the-docs-compare-knight', take: 'a', when: { attribute: 'style', after: 130, afterReduced: 0 } },
		// The rooftop run: each moment follows the courier's data-move or one of his animations.
		{ control: '.roof-run .courier', fx: 'contributing-improve-the-docs-run-steps', take: 'a', when: { animation: ['roof-run-stride'], at: 'start' }, motionOnly: true },
		{ control: '.roof-run .courier', fx: 'contributing-improve-the-docs-run-steps', take: 'a', when: { animation: ['roof-run-stride'], at: 'iteration' }, motionOnly: true },
		{ control: '.roof-run[data-move="jump"]', fx: 'contributing-improve-the-docs-run-jump', take: 'a', when: { attribute: 'data-move' } },
		{ control: '.roof-run .courier', fx: 'contributing-improve-the-docs-run-land', take: 'a', when: { animation: ['roof-run-leap'], at: 'end' }, motionOnly: true },
		{ control: '.roof-run[data-move="duck"]', fx: 'contributing-improve-the-docs-run-duck', take: 'a', when: { attribute: 'data-move' } },
		// He hangs in the air for 370 ms before he drops.
		{ control: '.roof-run[data-move="fall"]', fx: 'contributing-improve-the-docs-run-drop', take: 'a', when: { attribute: 'data-move', after: 370 }, motionOnly: true },
		{ control: '.roof-run[data-move="fallen"]', fx: 'contributing-improve-the-docs-run-bins', take: 'a', when: { attribute: 'data-move' } },
		{ control: '.roof-run[data-move="snag"]', fx: 'contributing-improve-the-docs-run-snag', take: 'a', when: { attribute: 'data-move' } },
	],
} satisfies PageSounds;
