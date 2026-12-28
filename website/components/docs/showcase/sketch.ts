// Where things sit in a showcase sketch. tooling/showcase-sketch.ts draws the ink into public/showcase/sketch/; the page places the screenshot with these same numbers.
export const SKETCH_DIR = '/showcase/sketch/';
/** Each size is drawn on its own: one unit is about one pixel where it is shown, so the pen keeps its width. */
export const SIZES = { card: 1, hero: 2.5, 'hero-phone': 1.1 } as const;
export type SketchSize = keyof typeof SIZES;
/** Each grid card's sheet lies at its own slight angle, in degrees; the app pages' drawings are level. */
export const ANGLES = [-3, 2, -2, 2.5];
/** The hatching angle every stroke of tone shares, as in the ink logos. */
export const HATCH = -0.8;
/** The layers of every sketch file, bottom to top; each is a `<g id>` the page draws with `<use>` in its own colour. */
export const CAST_LAYERS = ['sheet-shade', 'sheet-hatch'] as const;
/** Drawn over the sheet: the paper under the screenshot, then the hatching and ink over it. */
export const SHEET_UNDER = 'sheet-paper';
export const SHEET_OVER = ['sheet-texture', 'sheet-ink'] as const;

export const angleOf = (at: number, size: SketchSize) => (size === 'card' ? ANGLES[at % ANGLES.length]! : 0);

/** The drawing's box and the sheet's place in it, at one size. */
export function geometry(size: SketchSize) {
	const k = SIZES[size];
	// A level sheet needs no room to turn, so its left edge meets the text and it fills the width.
	const sheet = size === 'card' ? { cx: 156, cy: 100, w: 272, h: 170 } : { cx: 157, cy: 101, w: 299, h: 187 };
	return {
		view: { width: 320 * k, height: 212 * k },
		sheet: { cx: sheet.cx * k, cy: sheet.cy * k, w: sheet.w * k, h: sheet.h * k, margin: 7 * k },
		cast: [6 * k, 7 * k] as const,
	};
}

/** The screenshot's place on the sheet: the same rectangle and turn the tooling inks round. */
export function shotPlacement(at: number, size: SketchSize) {
	const { sheet } = geometry(size);
	return {
		x: sheet.cx - sheet.w / 2,
		y: sheet.cy - sheet.h / 2,
		width: sheet.w,
		height: sheet.h,
		transform: `rotate(${angleOf(at, size)} ${sheet.cx} ${sheet.cy})`,
	};
}

export const sketchFile = (slug: string, size: SketchSize) => `${SKETCH_DIR}${slug}${size === 'card' ? '' : '-' + size}.svg`;
