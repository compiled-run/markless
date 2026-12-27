import type { Picture } from './term-glossary.ts';

/** The elements page's words from its pinball table: a caption and the example's own drawing, and no glossary card. */
export const PINBALL: Readonly<Record<string, { readonly caption: string; readonly picture: Picture }>> = {
	plunger: {
		caption: 'The spring-loaded rod you pull back and let go to shoot the ball.',
		picture: {
			src: '/examples/ink/el-table-plunger.svg',
			width: 6,
			ratio: 1,
			room: 7.2,
			origin: '50% 50%',
			poses: [
				{ label: 'resting', rotate: '0rad', translate: '0 -10%' },
				{ label: 'pulled back', rotate: '0rad', translate: '0 10%' },
			],
		},
	},
	flipper: {
		caption: 'One of the two bats at the bottom that swing up to hit the ball.',
		picture: {
			src: '/examples/ink/el-table-flipper.svg',
			width: 5.75,
			ratio: 226 / 56,
			room: 5,
			origin: '12.39% 50%',
			poses: [
				{ label: 'down', rotate: '0.49rad', translate: '0 -40%' },
				{ label: 'up', rotate: '-0.38rad', translate: '0 30%' },
			],
		},
	},
};
