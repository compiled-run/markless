import { dirname, join, normalize } from 'pathe';
import { splitQuery } from './endings.ts';
import { isRecord, readJson } from './json.ts';

type PathAliases = {
	readonly directory: string;
	readonly base: string;
	readonly paths: ReadonlyArray<readonly [pattern: string, targets: readonly string[]]>;
};

type ProjectPackage = {
	readonly directory: string;
	readonly name: string | undefined;
	readonly exports: unknown;
	readonly imports: unknown;
};

export type Resolver = (specifier: string, importer: string) => string | null;

const inside = (directory: string, path: string) =>
	directory === '.' || path.startsWith(`${directory}/`);

function stringLeaves(value: unknown): string[] {
	if (typeof value === 'string') return [value];
	if (Array.isArray(value)) return value.flatMap(stringLeaves);
	return isRecord(value) ? Object.values(value).flatMap(stringLeaves) : [];
}

/** What `pattern`'s `*` stands for in `text`: the empty string without a star, null when they differ. */
function starMatch(pattern: string, text: string): string | null {
	const star = pattern.indexOf('*');
	if (star === -1) return pattern === text ? '' : null;
	const [head, tail] = [pattern.slice(0, star), pattern.slice(star + 1)];
	const fits =
		text.length >= head.length + tail.length && text.startsWith(head) && text.endsWith(tail);
	return fits ? text.slice(head.length, text.length - tail.length) : null;
}

function mapTargets(map: unknown, key: string): string[] {
	if (typeof map === 'string') return key === '.' ? [map] : [];
	if (!isRecord(map)) return [];
	const matches = Object.keys(map)
		.map((pattern) => ({ pattern, star: starMatch(pattern, key) }))
		.filter((match): match is { pattern: string; star: string } => match.star !== null)
		.toSorted((left, right) => right.pattern.length - left.pattern.length);
	const best = matches.find((match) => match.pattern === key) ?? matches[0];
	return best
		? stringLeaves(map[best.pattern]).map((target) => target.replaceAll('*', best.star))
		: [];
}

/** Finds the project file a written path or specifier names; null for anything outside the project. */
export function createResolver(
	files: ReadonlyMap<string, string>,
	paths: ReadonlySet<string>,
): Resolver {
	const packages: ProjectPackage[] = [];
	const configs = new Map<string, Record<string, unknown>>();
	for (const [path, source] of files) {
		const isPackage = path === 'package.json' || path.endsWith('/package.json');
		if (!isPackage && !/(?:^|\/)[jt]sconfig[^/]*\.json$/.test(path)) continue;
		const value = readJson(source);
		if (!isRecord(value)) continue;
		if (!isPackage) configs.set(path, value);
		else
			packages.push({
				directory: dirname(path),
				name: typeof value.name === 'string' ? value.name : undefined,
				exports: value.exports,
				imports: value.imports,
			});
	}
	packages.sort((left, right) => right.directory.length - left.directory.length);
	const aliases = readAliases(configs);

	const existing = (path: string) => {
		const normalized = normalize(path);
		return paths.has(normalized) ? normalized : null;
	};
	const firstExisting = (candidates: readonly string[]) => {
		for (const candidate of candidates) {
			const found = existing(candidate);
			if (found) return found;
		}
		return null;
	};

	const resolvePath = (path: string, importer: string): string | null => {
		if (path.startsWith('./') || path.startsWith('../'))
			return existing(join(dirname(importer), path));
		if (path.startsWith('/')) {
			// A leading slash starts at the Vite root, which is the importer's nearest folder that has the file.
			for (let directory = dirname(importer); ; directory = dirname(directory)) {
				const found = existing(join(directory, path.slice(1)));
				if (found || directory === '.') return found;
			}
		}
		if (path.startsWith('#')) {
			const owner = packages.find((entry) => inside(entry.directory, importer));
			if (!owner) return null;
			return firstExisting(
				mapTargets(owner.imports, path).map((target) => join(owner.directory, target)),
			);
		}
		for (const alias of aliases) {
			if (!inside(alias.directory, importer)) continue;
			for (const [pattern, targets] of alias.paths) {
				const star = starMatch(pattern, path);
				if (star === null) continue;
				const found = firstExisting(
					targets.map((target) => join(alias.base, target.replaceAll('*', star))),
				);
				if (found) return found;
			}
		}
		for (const entry of packages) {
			if (!entry.name || (path !== entry.name && !path.startsWith(`${entry.name}/`)))
				continue;
			const subpath = `.${path.slice(entry.name.length)}`;
			const targets =
				entry.exports === undefined ? [subpath] : mapTargets(entry.exports, subpath);
			return firstExisting(targets.map((target) => join(entry.directory, target)));
		}
		return null;
	};

	return (specifier, importer) =>
		resolvePath(specifier, importer) ?? resolvePath(splitQuery(specifier)[0], importer);
}

function readAliases(configs: ReadonlyMap<string, Record<string, unknown>>): PathAliases[] {
	const own = (
		path: string,
		seen: readonly string[] = [],
	): Omit<PathAliases, 'directory'> | null => {
		const config = configs.get(path);
		if (!config || seen.includes(path)) return null;
		const options = isRecord(config.compilerOptions) ? config.compilerOptions : {};
		if (isRecord(options.paths)) {
			const base = typeof options.baseUrl === 'string' ? options.baseUrl : '.';
			return {
				base: join(dirname(path), base),
				paths: Object.entries(options.paths).map(([pattern, targets]) => [
					pattern,
					stringLeaves(targets),
				]),
			};
		}
		for (const parent of stringLeaves(config.extends).toReversed()) {
			if (!parent.startsWith('.')) continue;
			const target = join(dirname(path), parent);
			const found = own(target.endsWith('.json') ? target : `${target}.json`, [
				...seen,
				path,
			]);
			if (found) return found;
		}
		return null;
	};
	return [...configs.keys()]
		.flatMap((path) => {
			const found = own(path);
			return found ? [{ directory: dirname(path), ...found }] : [];
		})
		.toSorted((left, right) => right.directory.length - left.directory.length);
}
