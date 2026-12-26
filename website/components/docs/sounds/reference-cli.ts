import type { PageSounds } from './types.ts';

export default {
	page: '/reference/cli',
	sounds: [
		{ control: '.cli-terminal .key', fx: 'reference-cli-session-enter', take: 'a', check: { press: '.cli-terminal .key' } },
	],
} satisfies PageSounds;
