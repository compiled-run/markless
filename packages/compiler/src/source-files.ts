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
