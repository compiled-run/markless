// Where things sit in a showcase card's drawing. tooling/showcase-sketch.ts draws the ink into public/showcase/sketch/; the card places the screenshot and labels with these same numbers.

export const SKETCH_DIR = '/showcase/sketch/';
export const VIEW = { width: 200, height: 142 };
export const SHEET = { cx: 97, cy: 68, w: 164, h: 102.5, margin: 7 };
/** Each card's sheet lies at its own slight angle, in degrees. */
export const ANGLES = [-3, 2, -2, 2.5];
/** The hatching angle every stroke of tone shares, as in the ink logos. */
export const HATCH = -0.8;
/** The layers of every sketch file, bottom to top; each is a `<g id>` the card draws with `<use>` in its own colour. */
export const CAST_LAYERS = ['sheet-shade', 'sheet-hatch'] as const;
/** Drawn over the sheet: the paper under the screenshot, then the hatching and ink over it. */
export const SHEET_UNDER = 'sheet-paper';
export const SHEET_OVER = ['sheet-texture', 'sheet-ink'] as const;

export const angleOf = (at: number) => ANGLES[at % ANGLES.length]!;

/** The screenshot's place on the sheet: the same rectangle and turn the tooling inks round. */
export function shotPlacement(at: number) {
	return {
		x: SHEET.cx - SHEET.w / 2,
		y: SHEET.cy - SHEET.h / 2,
		width: SHEET.w,
		height: SHEET.h,
		transform: `rotate(${angleOf(at)} ${SHEET.cx} ${SHEET.cy})`,
	};
}

export const sketchFile = (slug: string) => `${SKETCH_DIR}${slug}.svg`;
