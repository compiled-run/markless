import type { PageSounds } from './types.ts';

// The pages tree: a paper file lifted, set down in a folder, dropped on the paper, or slid back when refused.
export default {
	page: '/_pages-files-r6-2',
	sounds: [
		{ control: '.pages-tree .file', silent: true },
		{
			control: ".pages-tree .file[data-held='yes']",
			fx: 'how-it-works-the-big-idea-file-flap',
			take: 'a',
			when: { attribute: 'data-held' },
		},
		{
			control: ".pages-tree[data-drop^='tree']",
			fx: 'how-it-works-state-graph-piece-place',
			take: 'a',
			when: { attribute: 'data-drop' },
		},
		{
			control: ".pages-tree[data-drop^='out']",
			fx: 'api3-tree-drop',
			take: 'a',
			when: { attribute: 'data-drop' },
		},
		{
			control: ".pages-tree[data-drop^='back']",
			fx: 'build-shared-twice-photo-slide',
			take: 'a',
			when: { attribute: 'data-drop' },
			motionOnly: true,
		},
	],
} satisfies PageSounds;
