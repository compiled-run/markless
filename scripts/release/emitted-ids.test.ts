// Every `@markless/*` module id the compiler, bundler or router can write into an app must be one the packed package
// exports and builds. Inside this repo ids resolve to source files, so a missing export only shows once an app installs the packages.
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { expect, test } from 'vitest';
import { parse, walk } from '@markless/yuku/yuku';
import rootConfig from '../../vite.config.ts';
import { preparedPackages, RELEASED_ELSEWHERE, repoRoot } from './release-packages.mjs';

const EMITTERS = ['compiler', 'bundler', 'router', 'core', 'web'];

// Names that look like module ids and are not: a <script> type the page carries, and a Symbol.for key.
const NOT_MODULES = new Set(['@markless/core/route', '@markless/router/request-locals']);

type Packed = {
	readonly exports: Readonly<Record<string, unknown>>;
	/** Entry names `vp pack` builds, such as `fns/overlay`. */
	readonly entries: ReadonlySet<string>;
};

const packed = new Map<string, Packed>(
	preparedPackages().map((entry) => {
		const manifest = JSON.parse(readFileSync(entry.manifestPath, 'utf8'));
		const packs = [rootConfig.pack ?? []].flat().filter((pack) => pack.name === entry.name);
		return [
			entry.name,
			{
				exports: manifest.publishConfig?.exports ?? manifest.exports ?? {},
				entries: new Set(packs.flatMap((pack) => Object.keys(pack.entry ?? {}))),
			},
		];
	}),
);

/** What a package released from its own repository exports, read from the copy installed here. */
function installedExports(name: string): Readonly<Record<string, unknown>> {
	const manifest = createRequire(join(repoRoot, 'package.json')).resolve(`${name}/package.json`);
	return JSON.parse(readFileSync(manifest, 'utf8')).exports;
}

/** Why an installed app could not load `id`; an id ending in `*` stands for every name an emitter fills in there. */
function whyMissing(id: string): string | undefined {
	const [scope, name, ...rest] = id.split('/');
	const packageName = `${scope}/${name}`;
	const subpath = rest.length ? `./${rest.join('/')}` : '.';
	if (RELEASED_ELSEWHERE.has(packageName))
		return !rest.length || subpath in installedExports(packageName)
			? undefined
			: 'the installed package does not export it';
	const target = packed.get(packageName);
	if (!target) return 'no release package has this name';
	const wildcard = Object.keys(target.exports).find(
		(key) => key.endsWith('*') && subpath.startsWith(key.slice(0, -1)),
	);
	if (!(subpath in target.exports) && !wildcard) return 'the packed package does not export it';
	if (wildcard && !id.endsWith('*') && !target.entries.has(rest.join('/')))
		return 'the package builds no file for it';
	return undefined;
}

const QUOTED_ID = /(['"`])(@markless\/[\w-]+(?:\/[\w.-]+)*)(\/?)(?:\1|$)/g;

function idsIn(text: string, whole: boolean): string[] {
	if (whole && /^@markless\/[\w-]+(?:\/[\w.-]+)*$/.test(text)) return [text];
	return [...text.matchAll(QUOTED_ID)].map((match) => (match[3] ? `${match[2]}/*` : match[2]!));
}

function emittedIds(): Map<string, string> {
	const found = new Map<string, string>();
	for (const name of EMITTERS) {
		const src = join(repoRoot, 'packages', name, 'src');
		for (const file of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
			if (!file.endsWith('.ts') || file.endsWith('.d.ts')) continue;
			const path = join(src, file);
			const add = (ids: string[]) => {
				for (const id of ids) if (!found.has(id)) found.set(id, relative(repoRoot, path));
			};
			walk(parse(readFileSync(path, 'utf8'), { lang: 'ts' }).program, {
				Literal(node) {
					if (typeof node.value === 'string') add(idsIn(node.value, true));
				},
				TemplateElement(node) {
					add(idsIn(node.value.cooked ?? '', node.tail));
				},
			});
		}
	}
	return found;
}

test('every module id written into an app is exported and built by its packed package', () => {
	const ids = emittedIds();
	expect([...ids.keys()]).toEqual(
		expect.arrayContaining([
			'@markless/web/fns/*',
			'@markless/web/inline/sync-policy-core-lazy',
		]),
	);
	const missing = [...ids].flatMap(([id, file]) => {
		const why = NOT_MODULES.has(id) ? undefined : whyMissing(id);
		return why ? [`${id} (${file}): ${why}`] : [];
	});
	expect(missing).toEqual([]);
});
