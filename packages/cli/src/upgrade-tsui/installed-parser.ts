import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'pathe';
import type * as Satteri from 'satteri';
import { compare, valid } from 'semver';
import type * as Yuku from '@markless/yuku/yuku';
import { isRecord, readJson } from './json.ts';

export type Parser = Pick<typeof Yuku, 'parse' | 'Project' | 'walk'> & { readonly core: Yuku.Core };
export type MdxReader = Pick<typeof Satteri, 'mdxToMdast'>;
export type Tools = { readonly parser: Parser; readonly mdx: MdxReader | null };

const PAGE_PARSERS = ['@markless/yuku', '@tsrx/yuku'];
// The Markless packages that depend on the parser and the MDX reader, or on a package that does.
const CARRIERS = ['compiler', 'router', 'bundler', 'core', 'ui'].map((name) => `@markless/${name}`);

const hasFunctions = (value: unknown, names: readonly string[]) =>
	isRecord(value) && names.every((name) => typeof value[name] === 'function');

const isYuku = (value: unknown): value is typeof Yuku =>
	hasFunctions(value, ['parse', 'Project', 'walk']);
const isPageParser = (value: unknown): value is { readonly core: Yuku.Core } =>
	isRecord(value) && isRecord(value.core);
const isMdxReader = (value: unknown): value is MdxReader => hasFunctions(value, ['mdxToMdast']);

function installedAbove(name: string, from: string): string | null {
	for (let folder = dirname(from); ; folder = dirname(folder)) {
		const installed = join(folder, 'node_modules', name);
		if (existsSync(installed)) return installed;
		if (folder === dirname(folder)) return null;
	}
}

/** The oldest version of a package that the folders use; null when none has it installed. */
export function oldestInstalled(name: string, folders: readonly string[]): string | null {
	const versions = folders.flatMap((folder) => {
		const installed = installedAbove(name, join(folder, 'package.json'));
		const manifest = installed && join(installed, 'package.json');
		if (!manifest || !existsSync(manifest)) return [];
		const value = readJson(readFileSync(manifest, 'utf8'));
		const version = isRecord(value) ? valid(String(value.version)) : null;
		return version ? [version] : [];
	});
	return versions.toSorted(compare)[0] ?? null;
}

/** The file a package starts at, looked up as Node does from `from`; null when it is not installed. */
function find(name: string, from: string): string | null {
	// Node also looks in NODE_PATH, which pnpm sets for its own commands and which is not the project.
	if (!installedAbove(name, from)) return null;
	try {
		return createRequire(from).resolve(name);
	} catch {
		return null;
	}
}

const load = (path: string): Promise<unknown> => import(pathToFileURL(path).href);

/** Every place the project's own Markless packages can load a package from, nearest first. */
function installedFrom(folders: readonly string[]): string[] {
	const places = folders.map((folder) => join(folder, 'package.json'));
	for (const place of places)
		for (const name of CARRIERS) {
			const found = find(name, place);
			if (found && !places.includes(found)) places.push(found);
		}
	return places;
}

/** Loads the parser, and the MDX reader when a page needs it, from what the project has installed. */
export async function loadTools(folders: readonly string[], needsMdx: boolean): Promise<Tools> {
	const places = installedFrom(folders);
	const locate = (names: readonly string[]) => [
		...new Set(places.flatMap((place) => names.flatMap((name) => find(name, place) ?? []))),
	];
	const parsers = locate(PAGE_PARSERS);
	const parser = await firstParser(parsers);
	if (!parser && parsers.length)
		throw new Error(
			'Nothing was changed. The installed Markless is older than 0.17 and its parser cannot do this. Update your Markless packages first.',
		);
	const [mdxPath] = needsMdx ? locate(['satteri']) : [];
	const mdx = mdxPath ? await load(mdxPath) : null;
	if (!parser || (needsMdx && !isMdxReader(mdx)))
		throw new Error(
			'Nothing was changed. This command uses the parser that comes with your Markless packages, and it is not installed. Run npm install first.',
		);
	return { parser, mdx: isMdxReader(mdx) ? mdx : null };
}

async function firstParser(paths: readonly string[]): Promise<Parser | null> {
	for (const path of paths) {
		const yukuPath = find('yuku', path);
		if (!yukuPath) continue;
		const [page, yuku] = [await load(path), await load(yukuPath)];
		if (isPageParser(page) && isYuku(yuku))
			return { core: page.core, parse: yuku.parse, Project: yuku.Project, walk: yuku.walk };
	}
	return null;
}
