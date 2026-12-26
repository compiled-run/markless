import brandFaces from 'virtual:brand-font';
import shantellSans from './fonts/ShantellSans-latin-variable.woff2?url';
import recursive from './fonts/Recursive-upright-300-800.woff2?url';

/** One face for `new FontFace(family, source, descriptors)`. */
export type FontFaceEntry = {
	readonly family: string;
	readonly source: string;
	readonly descriptors: FontFaceDescriptors & { readonly sizeAdjust?: string };
};

/** Files the head preloads: the brand faces every page paints above the fold. Recursive (code) loads on use. */
export const PRELOADED_FONTS: readonly string[] = [...brandFaces.map(({ woff2 }) => woff2), shantellSans];

// Joy Elia: self-hosted under a TypeBerka Font Studio Basic License, so its files are not in git; a build without them draws it in Shantell Sans.
const BRAND: readonly FontFaceEntry[] = brandFaces.length
	? brandFaces.map(({ weight, woff2, woff }) => ({
			family: 'Joy Elia',
			source: `url(${woff2}) format('woff2'), url(${woff}) format('woff')`,
			descriptors: { style: 'normal', weight, display: 'swap' },
		}))
	: [
			{
				family: 'Joy Elia',
				source: `url(${shantellSans}) format('woff2')`,
				descriptors: { style: 'normal', weight: '400 700', display: 'swap' },
			},
		];

// Added by theme.js through document.fonts rather than @font-face; theme.js says why.
export const FONT_FACES: readonly FontFaceEntry[] = [
	...BRAND,
	// Shantell Sans: self-hosted, SIL Open Font License. The body face; one variable file covers the weight range.
	{
		family: 'Shantell Sans',
		source: `url(${shantellSans}) format('woff2')`,
		descriptors: { style: 'normal', weight: '400 700', display: 'swap' },
	},
	// Recursive: self-hosted, SIL Open Font License. The code face: MONO makes it a true monospace, CASL gives it a brush stroke.
	{
		family: 'Recursive',
		source: `url(${recursive}) format('woff2')`,
		descriptors: { style: 'normal', weight: '300 800', display: 'swap' },
	},
	// Arial scaled to the brand faces' width and line box, measured in Chromium, so a first visit's swap barely moves text.
	{
		family: 'Joy Elia fallback',
		source: "local('Arial'), local('ArialMT')",
		descriptors: { weight: '400', sizeAdjust: '104.2%', ascentOverride: '93.1%', descentOverride: '23%', lineGapOverride: '0%' },
	},
	{
		family: 'Joy Elia fallback',
		source: "local('Arial Bold'), local('Arial-BoldMT')",
		descriptors: { weight: '700', sizeAdjust: '105%', ascentOverride: '92.4%', descentOverride: '22.9%', lineGapOverride: '0%' },
	},
	{
		family: 'Shantell Sans fallback',
		source: "local('Arial'), local('ArialMT')",
		descriptors: { weight: '400 700', sizeAdjust: '109.8%', ascentOverride: '92.9%', descentOverride: '29.1%', lineGapOverride: '0%' },
	},
];
