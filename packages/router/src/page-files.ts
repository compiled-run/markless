// False only in a build of an app without .md pages, whose files then never name the ending.
declare const __MARKLESS_ROUTER_MD_PAGES__: boolean | undefined;

/** The endings a file under `pages/` can have to be a page, without their dots, as alternatives inside a pattern. */
export const PAGE_ENDING_PATTERN = 'tsui|mdx|md';

/** A page file's path from the app root. */
export const PAGE_FILE =
	typeof __MARKLESS_ROUTER_MD_PAGES__ === 'undefined' || __MARKLESS_ROUTER_MD_PAGES__
		? /^pages\/.+\.(?:tsui|mdx|md)$/
		: /^pages\/.+\.(?:tsui|mdx)$/;

/** The app's document file. */
export const DOCUMENT_FILE = 'document.tsui';
