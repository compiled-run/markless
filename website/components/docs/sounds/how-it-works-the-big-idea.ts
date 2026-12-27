import type { PageSounds } from './types.ts';

// A reset puts the seats back as it empties the hosts; the 20 ms wait lets the empty host keep that silent.
const figure = { keys: { on: 'figure.anatomy .stage', press: ['Escape', '1', 'ArrowRight', '2', 'ArrowDown'] } };

export default {
	page: '/how-it-works/the-big-idea',
	sounds: [
		{ control: '.scene[data-wobble]', fx: 'how-it-works-the-big-idea-file-flap', take: 'a', when: { attribute: 'data-wobble' } },
		{ control: '.scene[data-wobble] .host[data-on="yes"]', fx: 'how-it-works-the-big-idea-plan-land', take: 'a', when: { attribute: 'data-on' }, check: { ...figure, occurrences: 2 } },
		{ control: '.host[data-on="yes"] .seat[data-key^="b:"][data-picked="yes"]', fx: 'how-it-works-the-big-idea-seat-click', take: 'a', when: { attribute: 'data-picked', after: 20 }, check: figure },
		{ control: '.host[data-on="yes"] .seat[data-key^="p:"][data-picked="yes"]', fx: 'how-it-works-the-big-idea-seat-tap', take: 'a', when: { attribute: 'data-picked', after: 20 }, check: figure },
		{ control: '.dusty button', silent: true },
		{ control: '.dusty .sofa .robot', fx: 'how-it-works-the-big-idea-dusty-bump', take: 'a', when: { animation: ['dusty-stuck'], at: 'start', after: 60 }, motionOnly: true },
		{ control: '.dusty .sofa .robot', fx: 'how-it-works-the-big-idea-dusty-bump', take: 'a', when: { animation: ['dusty-stuck'], at: 'iteration', after: 60 }, motionOnly: true },
		{ control: '.dusty .sock', fx: 'how-it-works-the-big-idea-dusty-gulp', take: 'a', when: { animation: ['dusty-gulp'], at: 'start', after: 250 }, motionOnly: true },
		{ control: '.dusty .bed', fx: 'how-it-works-the-big-idea-dusty-uhoh', take: 'a', when: { appears: true, after: 400, afterReduced: 0 } },
		{ control: '.dusty .share', fx: 'how-it-works-the-big-idea-dusty-done', take: 'a', when: { appears: true, after: 500, afterReduced: 0 } },
		{ control: '.blocky :is(.grass, .dirt)', fx: 'how-it-works-the-big-idea-blocky-dig-dirt', take: 'a', check: { press: '.blocky .dirt' } },
		{ control: '.blocky :is(.stone, .coal, .gold, .diamond)', fx: 'how-it-works-the-big-idea-blocky-dig-stone', take: 'a', check: { press: '.blocky .stone' } },
		{ control: '.blocky .planks', fx: 'how-it-works-the-big-idea-blocky-dig-wood', take: 'a' },
		{ control: '.blocky :is(.air, .hole)', fx: 'how-it-works-the-big-idea-blocky-place', take: 'a', check: { press: '.blocky .air' } },
		{ control: '.cabin button', silent: true },
		{ control: '.cabin button.mine', fx: 'how-it-works-the-big-idea-cabin-sit', take: 'a', when: { attribute: 'class' }, check: { press: '.cabin button.free' } },
	],
} satisfies PageSounds;
