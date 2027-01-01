import { join, resolve } from 'pathe';

/** A name for a place in the project, `#content/*` to `/app/content/*`, as `package.json` or `tsconfig.json` gives it. */
export type FolderName = { readonly name: string; readonly target: string };

/** A field of data from outside, such as a settings file; undefined when it is not there. */
export function fieldOf(value: unknown, name: string): unknown {
	return isObject(value) ? Reflect.get(value, name) : undefined;
}

const isObject = (value: unknown): value is object =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const entriesOf = (value: unknown): Array<[string, unknown]> =>
	isObject(value) ? Object.entries(value) : [];

/** The `imports` of the `package.json` in `folder`. */
export function packageNames(manifest: unknown, folder: string): FolderName[] {
	return entriesOf(fieldOf(manifest, 'imports')).flatMap(([name, value]) => {
		const target = targetOf(value);
		return target?.startsWith('./') ? [{ name, target: join(folder, target) }] : [];
	});
}

function targetOf(value: unknown): string | undefined {
	if (typeof value === 'string') return value;
	if (Array.isArray(value)) return value.map(targetOf).find((target) => target !== undefined);
	for (const [condition, target] of entriesOf(value))
		if (condition === 'import' || condition === 'default') return targetOf(target);
	return undefined;
}

/** The `paths` TypeScript hands over with the project's other settings. */
export function pathNames(compilerOptions: unknown, project: string): FolderName[] {
	const base =
		[fieldOf(compilerOptions, 'baseUrl'), fieldOf(compilerOptions, 'pathsBasePath')].find(
			(path) => typeof path === 'string',
		) ?? project;
	return entriesOf(fieldOf(compilerOptions, 'paths')).flatMap(([name, targets]) =>
		(Array.isArray(targets) ? targets : [])
			.filter((target) => typeof target === 'string')
			.map((target) => ({ name, target: resolve(String(base), target) })),
	);
}

/** The folders a name can lead to, the most exact match first. */
export function foldersNamed(folder: string, names: readonly FolderName[]): string[] {
	return names
		.flatMap(({ name, target }) => {
			const star = between(folder, name);
			return star === undefined
				? []
				: [
						{
							length: name.includes('*') ? name.indexOf('*') : Infinity,
							path: target.replace('*', () => star),
						},
					];
		})
		.sort((left, right) => (left.length === right.length ? 0 : right.length - left.length))
		.map(({ path }) => resolve(path));
}

/** What a folder is called, by every name that leads to it. */
export function namesOf(folder: string, names: readonly FolderName[]): string[] {
	return names.flatMap(({ name, target }) => {
		const star = between(folder, target);
		return star === undefined || (star === '' && target.includes('*'))
			? []
			: [name.replace('*', () => star)];
	});
}

/** The text `*` stands for when `value` fits `pattern`; empty for a pattern without one. */
function between(value: string, pattern: string): string | undefined {
	const at = pattern.indexOf('*');
	if (at < 0) return withoutSlash(value) === withoutSlash(pattern) ? '' : undefined;
	const [before, after] = [pattern.slice(0, at), pattern.slice(at + 1)];
	return value.length >= before.length + after.length &&
		value.startsWith(before) &&
		value.endsWith(after)
		? value.slice(before.length, value.length - after.length)
		: undefined;
}

const withoutSlash = (path: string): string => (path.endsWith('/') ? path.slice(0, -1) : path);
