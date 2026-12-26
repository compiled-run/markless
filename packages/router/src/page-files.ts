/** The endings a file under `pages/` can have to be a page, without their dots, as alternatives inside a pattern. */
export const PAGE_ENDING_PATTERN = 'tsui|mdx';

/** A page file's path from the app root. */
export const PAGE_FILE = /^pages\/.+\.(?:tsui|mdx)$/;

/** The app's document file. */
export const DOCUMENT_FILE = 'document.tsui';
