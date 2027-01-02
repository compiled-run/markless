/** The endings of the files Markless code is written in. */
export const MARKLESS_SOURCE_ENDINGS = ['.tsui'] as const;

/** One of those endings without its dot, as alternatives inside a pattern. */
export const MARKLESS_SOURCE_ENDING_PATTERN = MARKLESS_SOURCE_ENDINGS.map((ending) =>
	ending.slice(1),
).join('|');

/** A module id or import specifier that names a Markless source file, with or without a query or hash. */
export const MARKLESS_SOURCE_ID = new RegExp(
	`\\.(?:${MARKLESS_SOURCE_ENDING_PATTERN})(?:[?#].*)?$`,
);

const MARKDOWN_ENDING = /\.mdx?$/;

/** Whether an import can lead to a component Markless compiles: a Markless source, or a Markdown file the build makes one of. */
export function canNameComponent(specifier: string): boolean {
	return MARKLESS_SOURCE_ID.test(specifier) || isMarkdownImport(specifier);
}

/** Whether an import names a Markdown file the build makes a component of. */
export function isMarkdownImport(specifier: string): boolean {
	return MARKDOWN_ENDING.test(specifier);
}

/** The endings of the modules a Markdown file's named exports live in, apart from its component. */
export const MARKDOWN_VALUE_ENDINGS = { frontmatter: '.frontmatter.js', md: '.text.js' } as const;

/** Whether a source file is one the build makes of a Markdown file: its component, or one of its values. */
export function isMadeOfMarkdown(file: string): boolean {
	return (
		markdownFileOfValue(file) !== undefined ||
		(isMarklessSourceFile(file) && isMarkdownImport(withoutMarklessEnding(file)))
	);
}

/** The module a named import is read from: a Markdown file's values are not in the module of its component. */
export function sourceOfNamedImport(specifier: string, name: string): string {
	return isMarkdownImport(specifier) && isMarkdownValue(name)
		? `${specifier}${MARKDOWN_VALUE_ENDINGS[name]}`
		: specifier;
}

/** The module that has a Markdown file's details as its default export, which is what code reads from the file's own default import. */
export function detailsOf(specifier: string): string {
	return `${specifier}${MARKDOWN_VALUE_ENDINGS.frontmatter}`;
}

/** The Markdown file whose value a module of `sourceOfNamedImport` holds, or nothing for any other specifier. */
export function markdownFileOfValue(specifier: string): string | undefined {
	const ending = Object.values(MARKDOWN_VALUE_ENDINGS).find((each) => specifier.endsWith(each));
	const file = ending && specifier.slice(0, -ending.length);
	return file && isMarkdownImport(file) ? file : undefined;
}

const isMarkdownValue = (name: string): name is keyof typeof MARKDOWN_VALUE_ENDINGS =>
	Object.hasOwn(MARKDOWN_VALUE_ENDINGS, name);

/** Stops at a file that still has the ending `.tsui` replaced. */
export function refuseOldEnding(path: string): void {
	if (!path.endsWith('.tsrx')) return;
	const owner = installedPackage(path);
	if (owner === undefined)
		throw new Error(
			`MARKLESS_TSRX_FILE_UNSUPPORTED: ${path} ends in .tsrx, which Markless does not read. Rename the project's files with: npx create-markless upgrade tsui`,
		);
	throw new Error(
		`MARKLESS_TSRX_FILE_UNSUPPORTED: ${path} ends in .tsrx, which Markless does not read. The file belongs to the installed package ${owner}: update ${owner} to a version with .tsui files`,
	);
}

/** The name of the package in `node_modules` that holds the file, or nothing for a project's own file. */
function installedPackage(path: string): string | undefined {
	const parts = path.split(/[\\/]/);
	const at = parts.lastIndexOf('node_modules') + 1;
	if (at === 0) return undefined;
	return parts.slice(at, parts[at]!.startsWith('@') ? at + 2 : at + 1).join('/');
}

/** Whether a plain path, one without a query or hash, names a Markless source file. */
export function isMarklessSourceFile(path: string): boolean {
	return MARKLESS_SOURCE_ENDINGS.some((ending) => path.endsWith(ending));
}

/** `path` without its Markless ending, or as it came when it has none. */
export function withoutMarklessEnding(path: string): string {
	const ending = MARKLESS_SOURCE_ENDINGS.find((candidate) => path.endsWith(candidate));
	return ending === undefined ? path : path.slice(0, -ending.length);
}
