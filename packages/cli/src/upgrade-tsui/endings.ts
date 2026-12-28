export const OLD_ENDING = '.tsrx';
export const NEW_ENDING = '.tsui';

/** A replacement of `[start, end)` in one file's text. */
export type Edit = { readonly start: number; readonly end: number; readonly text: string };

export function applyEdits(source: string, edits: readonly Edit[]): string {
	let result = '';
	let position = 0;
	for (const edit of edits.toSorted((left, right) => left.start - right.start)) {
		if (edit.start < position) throw new Error('Two edits of one file overlap.');
		result += source.slice(position, edit.start) + edit.text;
		position = edit.end;
	}
	return result + source.slice(position);
}

/** The new packages, each at the version its first release carries. */
const PACKAGES: Readonly<Record<string, { readonly name: string; readonly version: string }>> = {
	'@tsrx/yuku': { name: '@markless/yuku', version: '0.11.0' },
	'@tsrx/oxc': { name: '@markless/oxc', version: '0.27.0' },
};
export const REMOVED_PACKAGE = '@tsrx/content-mapper';
/** Read pages for TypeScript 5. TypeScript 7.1 reads them through `@markless/compiler`. */
export const REMOVED_PLUGIN = '@markless/typescript-plugin';
export const REMOVED_PLUGINS: readonly string[] = [
	REMOVED_PLUGIN,
	'@markless/router/typescript-plugin',
];
const RENAMED_SUBPATHS: Readonly<Record<string, string>> = {
	'@tsrx/yuku/yuku-tsrx.wasm': '@markless/yuku/yuku-tsui.wasm',
};

/** Every place a text names the old ending, a renamed package or a removed one. */
export const oldNames = (text: string): number[] =>
	Array.from(
		text.matchAll(
			/\.tsrx(?![\w-])|@tsrx\/|"tsrx"|(?<=[({,|])tsrx(?=[,}|)])|@markless\/(?:router\/)?typescript-plugin/g,
		),
		(match) => match.index,
	);

export const renamedPackage = (name: string): string | undefined => PACKAGES[name]?.name;

export function renamedPackageSpecifier(specifier: string): string | undefined {
	const [path = '', query = ''] = splitQuery(specifier);
	const subpath = RENAMED_SUBPATHS[path];
	if (subpath) return subpath + query;
	const name = Object.keys(PACKAGES).find((old) => path === old || path.startsWith(`${old}/`));
	return name && PACKAGES[name]!.name + specifier.slice(name.length);
}

/** `^0.25.0` of a renamed package as the new package's version, with its range sign; anything but a version stays. */
export function renamedVersion(oldName: string, spec: string): string {
	const range = /^([~^]?)\d+\.\d+\.\d+$/.exec(spec);
	return range ? range[1]! + PACKAGES[oldName]!.version : spec;
}

/** `npm:@tsrx/oxc@0.25.0` with the new name and version. */
export function renamedAlias(spec: string): string | undefined {
	const alias = /^npm:(@tsrx\/[a-z]+)@(.+)$/.exec(spec);
	const name = alias && renamedPackage(alias[1]!);
	return name ? `npm:${name}@${renamedVersion(alias[1]!, alias[2]!)}` : undefined;
}

export function splitQuery(specifier: string): [path: string, query: string] {
	const at = specifier.search(/[?#]/);
	return at === -1 ? [specifier, ''] : [specifier.slice(0, at), specifier.slice(at)];
}

export const withNewEnding = (path: string) => path.slice(0, -OLD_ENDING.length) + NEW_ENDING;

/** The glob with each `.tsrx` ending changed, alone or in a list such as `*.{ts,tsrx}`; undefined when it has none. */
export function renamedGlob(glob: string): string | undefined {
	const renamed = glob
		.replace(/\.tsrx(?=$|[,}|)])/g, NEW_ENDING)
		.replace(/\.[@?*+!]?[({][^(){}]*[)}](?=$|[,}|)])/g, (list) =>
			list.replace(/(?<=[({,|])tsrx(?=[,}|)])/g, 'tsui'),
		);
	return renamed === glob ? undefined : renamed;
}

export const isGlob = (text: string) => /[*?{}[\]()!]/.test(text);
