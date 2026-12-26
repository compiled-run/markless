// The shop page with its two cards above the browser's element inspector: an elements tree and the rules pane.
import { pageArt } from '../two-files/page.ts';
import type { Scopes } from './model.ts';
import { panesArt } from './panes.ts';

/** The whole figure, frozen into inspector.art.ts; the added classes come from the compiler. */
export function drawing(scopes: Scopes) {
	return {
		scopes,
		page: pageArt(false),
		panes: panesArt(),
	};
}
