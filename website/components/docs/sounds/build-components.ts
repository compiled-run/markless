import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

const robot = { keys: { on: ".toy[data-kind='robot'] .key", press: ['ArrowRight'] } };
const mouse = { keys: { on: ".toy[data-kind='mouse'] .key", press: ['ArrowRight'] } };
const frog = { keys: { on: ".toy[data-kind='frog'] .key", press: ['ArrowRight'] } };
const toys = [['robot', robot], ['mouse', mouse], ['frog', frog]] as const;
const steps = { animation: ['nursery-beat', 'nursery-step'], at: 'iteration' } as const;
// A first turn's step code is still loading at the first beat, so the toy may walk another beat before it stops.
const beats = 'beats' as const;

// Lighting a rocket: its touch paper fizzes, it whooshes up, its own burst bangs, and the crowd oohs as the count goes up.
const light = (n: number) => ({ press: `.fireworks .rocket:nth-child(${n}) .fuse` });
export const FIREWORKS: PageSounds['sounds'] = [
	{ control: '.fireworks .fuse', silent: true },
	{ control: '.fireworks .fuse', fx: 'build-components-fireworks-fuse', take: 'a', when: { animation: ['fireworks-fizz'] }, check: light(1) },
	{ control: '.fireworks .fuse', fx: 'build-components-fireworks-launch', take: 'a', when: { animation: ['fireworks-climb'] }, motionOnly: true, check: light(1) },
	{ control: ".fireworks [data-color='gold'] .burst", fx: 'build-components-fireworks-burst', take: 'a', when: { animation: ['fireworks-fade'] }, check: light(1) },
	{ control: ".fireworks [data-color='red'] .burst", fx: 'build-components-fireworks-burst', take: 'b', when: { animation: ['fireworks-fade'] }, check: light(2) },
	{ control: ".fireworks [data-color='green'] .burst", fx: 'build-components-fireworks-burst', take: 'c', when: { animation: ['fireworks-fade'] }, check: light(3) },
	{ control: ".fireworks [data-color='silver'] .burst", fx: 'build-components-fireworks-burst', take: 'd', when: { animation: ['fireworks-fade'] } },
	// The tag is also written when the example first renders or reruns, with the count at 0.
	{ control: ".fireworks .crowd:not([data-oohs='0']) .tag", fx: 'build-components-fireworks-ooh', take: 'a', when: { text: true, after: 150 }, volume: 0.7, check: light(1) },
];

export default {
	page: '/build/components',
	sounds: [
		{ control: '.feed nav button', ui: THINGS.avatar },
		// An arrow key turns the key a whole turn by writing its rotation; a held key is turned by the pointer below.
		...toys.map(([kind, check]) => ({
			control: `.nursery [data-kind='${kind}'] .key:not(.held)`,
			fx: 'windup-wind',
			take: 'a',
			when: { attribute: 'style', every: true } as const,
			example: 'nursery',
			check,
		})),
		{ control: ".nursery [data-kind='robot'] .tin", fx: 'windup-walk', take: 'd', when: steps, example: 'nursery', check: { ...robot, occurrences: beats } },
		{ control: ".nursery [data-kind='mouse'] .tin", fx: 'windup-walk', take: 'b', when: steps, example: 'nursery', check: { ...mouse, occurrences: beats } },
		{
			control: ".nursery [data-kind='frog'] .tin",
			fx: 'build-components-toys-hop',
			take: 'a',
			when: steps,
			example: 'nursery',
			check: { ...frog, occurrences: beats },
		},
		...toys.map(([kind, check]) => ({
			control: `.nursery .toy[data-kind='${kind}']:not([data-wound])`,
			fx: 'build-components-toys-stop',
			take: 'a',
			when: { attribute: 'data-wound' },
			example: 'nursery',
			check,
		})),
		// Letting go of a key that has wound its toy; only a real pointer can wind and let go.
		{
			control: ".nursery [data-wound='true'] .key:not(.held)",
			fx: 'build-components-toys-release',
			take: 'a',
			when: { attribute: 'class' },
			example: 'nursery',
		},
		{ control: '.toy:has(.key.held) .tag', fx: 'windup-wind', take: 'a', when: { text: true }, example: 'nursery' },
		...FIREWORKS,
		{ control: '.phone .dots', ui: THINGS.paperTap },
		// The phone's --shown changes once per screen change, by swipe, dot or arrow key.
		{
			control: '.phone',
			fx: 'build-components-children4-phone-slide',
			take: 'a',
			when: { attribute: 'style', replaced: true },
			motionOnly: true,
			check: { keys: { on: '.phone .glass', press: ['ArrowRight'] } },
		},
	],
} satisfies PageSounds;
