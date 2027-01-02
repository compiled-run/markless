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
	return entriesOf(value)
		.filter(([condition]) => condition === 'import' || condition === 'default')
		.map(([, target]) => targetOf(target))
		.find((target) => target !== undefined);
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

// As the build does: a name is resolved for the files of the folder, so one without a `*` leads to no folder.
const FILES = '/*.md';

/** The folders a name can lead to, the most exact match first. */
export function foldersNamed(folder: string, names: readonly FolderName[]): string[] {
	return names
		.flatMap(({ name, target }) => {
			const path = mapped(withoutSlash(folder), name, target);
			return path === undefined ? [] : [{ length: name.indexOf('*'), path }];
		})
		.sort((left, right) => right.length - left.length)
		.map(({ path }) => resolve(path));
}

/** What a folder is called, by every name that leads to it. */
export const namesOf = (folder: string, names: readonly FolderName[]): string[] =>
	names.flatMap(({ name, target }) => mapped(folder, target, name) ?? []);

/** Where `folder` leads when `from` stands for `to`; both hold one `*`. */
function mapped(folder: string, from: string, to: string): string | undefined {
	const files = folder + FILES;
	const at = from.indexOf('*');
	if (at < 0 || !to.includes('*')) return undefined;
	const [before, after] = [from.slice(0, at), from.slice(at + 1)];
	if (files.length < before.length + after.length) return undefined;
	if (!files.startsWith(before) || !files.endsWith(after)) return undefined;
	const star = files.slice(before.length, files.length - after.length);
	const found = to.replace('*', () => star);
	return found.endsWith(FILES) ? found.slice(0, -FILES.length) : undefined;
}

const withoutSlash = (path: string): string => (path.endsWith('/') ? path.slice(0, -1) : path);
