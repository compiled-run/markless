import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Not imported, so a test that mocks node:fs for the bundler still reads the real pages.
const { readdirSync } = process.getBuiltinModule('node:fs');

export const PAGES_DIR = fileURLToPath(new URL('../pages', import.meta.url));

// A page or folder named `_*` is an untracked trial round CI never sees, so site-wide tests cover shipped pages.
export function isTrialPage(page: string): boolean {
	return page.split(/[\\/]/).some((segment) => segment.startsWith('_'));
}

function mdxFiles(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) return mdxFiles(path);
		return entry.name.endsWith('.mdx') ? [relative(PAGES_DIR, path)] : [];
	});
}

/** The `.mdx` pages that ship, as paths relative to `PAGES_DIR`, sorted. */
export function shippedPages(): string[] {
	return mdxFiles(PAGES_DIR).filter((page) => !isTrialPage(page)).toSorted();
}

/** The trial-round `.mdx` pages, as paths relative to `PAGES_DIR`, sorted. */
export function trialPages(): string[] {
	return mdxFiles(PAGES_DIR).filter(isTrialPage).toSorted();
}
