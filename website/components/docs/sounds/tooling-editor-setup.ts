import type { PageSounds } from './types.ts';

export default {
	page: '/tooling/editor-setup',
	sounds: [
		{ control: '.anatomy .scene[data-installed]', fx: 'tooling-editor-click', take: 'a', when: { attribute: 'data-installed' } },
		{ control: '.anatomy .scene[data-typo]', fx: 'tooling-editor-type', take: 'a', when: { attribute: 'data-typo' } },
		// The balloon defence: towers firing, balloons bursting, and the duck taking the wave's end.
		{ control: '.pop-field .cannon', fx: 'tooling-editor-setup-defense-cannon', take: 'a', when: { animation: ['pop-field-kick'], at: 'start' }, motionOnly: true },
		{ control: '.pop-field .cannon', fx: 'tooling-editor-setup-defense-cannon', take: 'a', when: { animation: ['pop-field-kick'], at: 'iteration' }, motionOnly: true },
		{ control: '.pop-field .bow', fx: 'tooling-editor-setup-defense-darts', take: 'a', when: { animation: ['pop-field-loose'], at: 'start' }, motionOnly: true },
		{ control: '.pop-field .bow', fx: 'tooling-editor-setup-defense-darts', take: 'a', when: { animation: ['pop-field-loose'], at: 'iteration' }, motionOnly: true },
		{ control: '.pop-field .burst', fx: 'tooling-editor-setup-defense-pop', take: 'a', when: { animation: ['pop-field-burst'], at: 'start' } },
		{ control: '.pop-field[data-mood="cross"]', fx: 'tooling-editor-setup-defense-duck-cross', take: 'a', when: { attribute: 'data-mood' } },
		{ control: '.pop-field[data-mood="glad"]', fx: 'tooling-editor-setup-defense-duck-glad', take: 'a', when: { attribute: 'data-mood' } },
	],
} satisfies PageSounds;
