import type { PageSounds } from './types.ts';

// The barber's chair: the wet brush while it moves on his face, two snips as a new cut appears, the brush knocking back into its mug.
export default {
	page: '/_links-differs-r6-3',
	sounds: [
		{
			control: ".barber-chair .visit[data-mood='tickled'] .brush",
			fx: 'links-differs-r6-barber-lather',
			take: 'a',
			when: { attribute: 'style', every: true },
			loop: true,
			hold: { ms: 140, fade: 80 },
		},
		{
			control: '.barber-chair .hair',
			fx: 'links-differs-r6-barber-snip',
			take: 'a',
			when: { attribute: 'data-cut', replaced: true },
		},
		{
			control: ".barber-chair .brush:not([data-held='true'])",
			fx: 'links-differs-r6-barber-mug',
			take: 'a',
			when: { attribute: 'data-held', after: 260, afterReduced: 0 },
		},
	],
} satisfies PageSounds;
