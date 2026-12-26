import type { PageSounds } from './types.ts';
import tree from './_pages-files-r6-2.ts';
import branch from './_pages-tree-art-2.ts';

export default {
	page: '/router/pages',
	sounds: [
		...tree.sounds,
		...branch.sounds,
		{ control: '.fs-reel .turn', ui: 'sd-standard' },
		{ control: '.fs-reel .reel button', ui: 'sd-clicky' },
		{ control: ".fs-reel .reel [data-name='boss'][aria-pressed='true']", fx: 'router-pages-many3-boss', take: 'a', when: { attribute: 'aria-pressed', after: 250 } },
		{ control: '.district-wall .place', fx: 'router-pages-district-map-tap', take: 'a' },
		{ control: ".district-wall[data-beat$='-404']", fx: 'router-pages-district-redact', take: 'a', when: { attribute: 'data-beat' } },
	],
} satisfies PageSounds;
