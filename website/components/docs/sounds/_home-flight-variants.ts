import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

function wingsAndCall(name: string, wings: string | string[], call: string): PageSounds['sounds'] {
	const sky = '.flight[data-course="' + name + '"] .sky';
	return [
		{ control: sky, fx: 'home-flight-flap', take: wings, volume: .76, when: { attribute: 'data-beat' } },
		{ control: sky + ':is([data-beat$="3"], [data-beat$="9"])', fx: call, take: 'a', volume: .34, when: { attribute: 'data-beat' } },
	];
}

function results(name: string, point: string, lost: string): PageSounds['sounds'] {
	const sky = '.flight[data-course="' + name + '"] .sky';
	return [
		{ control: sky + ':not([data-score="0"])', fx: point, take: 'a', volume: .52, when: { attribute: 'data-score' } },
		{ control: sky + '[data-lost="yes"]', fx: lost, take: 'a', volume: .64, when: { attribute: 'data-lost' } },
	];
}

function flight(name: string, wings: string | string[], call: string, point: string, lost: string): PageSounds['sounds'] {
	return [...wingsAndCall(name, wings, call), ...results(name, point, lost)];
}

export function birdSounds(course: 'coffee' | 'canyon'): PageSounds['sounds'] {
	return [
		{ control: '.flight .device[aria-pressed="false"]', ui: THINGS.singleKey, volume: .52 },
		{ control: '.flight .sky, .flight .device[aria-pressed="true"]', silent: true },
		...wingsAndCall(course, ['a', 'c'], 'middleware-locals-r6-5-wren'),
	];
}

export function cactusExpress(course: 'coffee' | 'canyon'): PageSounds['sounds'] {
	return [...birdSounds(course), ...results(course, 'api-saloon-coin', 'how-it-works-the-big-idea-dusty-bump')];
}

export default {
	page: '/_home-flight-variants',
	sounds: [
		...cactusExpress('canyon'),
		...flight('lantern', 'a', 'middleware-locals-r6-5-robin', 'build-shared-far-cabin-chime', 'how-it-works-the-big-idea-blocky-dig-wood'),
		...flight('harbor', 'b', 'middleware-locals-r6-5-wren', 'links-inplace-gondola-bell', 'api2m-sea-splash'),
		...flight('stack', 'c', 'home-flight-chirp', 'home-flight-point', 'pages-files-r6-3-splat'),
		...flight('snow', 'd', 'middleware-locals-r6-5-tit', 'payload-ships-ice', 'shared-towers-snow-hit'),
		...flight('roast', ['b', 'd'], 'home-flight-chirp', 'router-pages-many2-service-bell', 'links-inplace2-pipe-bump'),
	],
} satisfies PageSounds;
