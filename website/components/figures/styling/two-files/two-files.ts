// Two editor sheets, profile.tsui and product.tsui, each with its own .card rule, above the shop page holding the two cards they make.
import { editorArt } from './editor.ts';
import type { Scopes } from './model.ts';
import { pageArt } from './page.ts';

/** The whole figure, frozen into two-files.art.ts; the added classes come from the compiler. */
export function drawing(scopes: Scopes) {
	return {
		scopes,
		files: [editorArt(6100), editorArt(6300)],
		page: pageArt(true),
	};
}
