import { readFileSync } from 'node:fs';
import {
	forgetAt,
	handedUses,
	PATH_END,
	useKeepsLiteral,
	useKeepsLiteralThrough,
	type CallReachImportUse,
	type ParameterUsesOf,
	type ExportWriter,
	type ModuleCallReach,
	type PlainShape,
} from '@markless/compiler';
import type { LinkResolveContext } from '../link-driver.ts';
import { TSRX_SOURCE_FILE } from '../virtual-ids.ts';
import { isNodeBuiltinSpecifier } from '../vite/browser-node-guard.ts';
import { isDataModule, moduleCallReachOf, resolveImport } from './call-reach.ts';

/** Where some module may write into an app module's export of a literal; null when none does. */
export type ExportWriters = (moduleId: string, exportName: string) => ExportWriter | null;

/** The build's resolver, and its loader for modules that are not the app's own files: generated entries, dependencies. */
export type AppGraphContext = LinkResolveContext & {
	load?: (options: { id: string }) => Promise<{
		readonly importedIds: readonly string[];
		readonly dynamicallyImportedIds: readonly string[];
	} | null>;
};

type Into = NonNullable<CallReachImportUse['into']>;

const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;
const LONGEST_CHAIN = 64;

/**
 * Every use the app's modules make of what they import, judged against the literal it reaches. The app's modules are
 * the scripts under `root` that the build's `entries` reach (imports, literal globs, worker starts, and generated or
 * dependency modules between them), visited in path order so the answer depends only on the files; a module no entry
 * reaches never runs in the page. A reached module that reaches modules by a name no specifier states, or one that
 * does not parse, may write into anything.
 */
export async function exportWritersOf(
	context: AppGraphContext,
	entries: readonly string[],
	root: string,
): Promise<ExportWriters> {
	const graph = await appGraph(context, entries, root);
	const files = graph.files;
	const inApp = new Set(files);
	type Written = {
		after?: ExportWriter;
		atLoad: { module: string; offset: number; key?: true }[];
		paths: (readonly string[])[];
		heldBy: { module: string; local: string }[];
	};
	const written = new Map<string, Written>();
	let anywhere: ExportWriter | null = graph.unread === null ? null : { module: graph.unread, offset: 0, how: 'opaque-import' };
	const entry = (module: string, local: string) => {
		const key = `${module}\n${local}`;
		let found = written.get(key);
		if (!found) written.set(key, (found = { atLoad: [], paths: [], heldBy: [] }));
		return found;
	};
	const record = (module: string, local: string, writer: ExportWriter) => {
		entry(module, local).after ??= writer;
	};

	const origins = async (
		module: string,
		name: string,
		depth: number,
	): Promise<{ module: string; local: string; facts: ModuleCallReach; name: string }[]> => {
		const facts = moduleCallReachOf(module);
		if (!facts || depth > LONGEST_CHAIN) return [];
		if (facts.data) return [{ module, local: 'default', facts, name }];
		if (name === '*') {
			const all = await Promise.all(
				[
					...Object.keys(facts.exports).map((own) => origins(module, own, depth + 1)),
					...facts.starExports.map(async (star) => {
						const next = await resolveImport(context, module, facts.imports[star]!.specifier);
						return next ? origins(next, '*', depth + 1) : [];
					}),
				],
			);
			return all.flat();
		}
		const plain = facts.plainExports?.[name];
		if (plain) return [{ module, local: plain.local, facts, name }];
		const target = facts.exports[name];
		if (target && 'import' in target) {
			const next = await resolveImport(context, module, facts.imports[target.import]!.specifier);
			return next ? origins(next, target.name, depth + 1) : [];
		}
		if (target) return [];
		for (const star of facts.starExports) {
			const next = await resolveImport(context, module, facts.imports[star]!.specifier);
			const found = next ? await origins(next, name, depth + 1) : [];
			if (found.length > 0) return found;
		}
		return [];
	};

	// What an imported function does with a value it is handed, resolved before the uses are judged.
	const handedTo = new Map<string, ReturnType<ParameterUsesOf>>();
	const handedKey = (module: string, into: Into) =>
		`${module}\n${into.specifier}\n${into.name}\n${into.arg}${into.spread ? '...' : ''}`;
	const resolveHanded = async (module: string, into: Into, depth: number) => {
		const key = handedKey(module, into);
		if (handedTo.has(key) || depth > LONGEST_CHAIN) return;
		handedTo.set(key, null);
		if (isNodeBuiltinSpecifier(into.specifier)) return;
		const next = await resolveImport(context, module, into.specifier);
		const found = next ? await exportedParameters(next, into.name, 0) : null;
		const uses = found ? handedUses(found.params, into) : null;
		if (!found || !uses) return;
		handedTo.set(key, { module: found.module, uses });
		for (const use of uses) if (use.into) await resolveHanded(found.module, use.into, depth + 1);
	};

	// The function an export names, through re-exports and `export *`, with what it does with each value it is handed.
	const exportedParameters = async (
		module: string,
		name: string,
		depth: number,
	): Promise<{ module: string; params: NonNullable<ModuleCallReach['parameterUses']>[string] } | null> => {
		const facts = moduleCallReachOf(module);
		if (!facts || depth > LONGEST_CHAIN) return null;
		const params = facts.parameterUses?.[name];
		if (params) return { module, params };
		const own = facts.exports[name];
		if (own) {
			if (!('import' in own) || own.name === '*') return null;
			const next = await resolveImport(context, module, facts.imports[own.import]!.specifier);
			return next ? exportedParameters(next, own.name, depth + 1) : null;
		}
		for (const star of facts.starExports) {
			const next = await resolveImport(context, module, facts.imports[star]!.specifier);
			const found = next ? await exportedParameters(next, name, depth + 1) : null;
			if (found) return found;
		}
		return null;
	};

	const originsOf = async (importer: string, specifier: string, name: string) => {
		// A Node built-in is no module of the app, and resolving one from a Node-only script would look like page code.
		if (isNodeBuiltinSpecifier(specifier)) return [];
		const target = await resolveImport(context, importer, specifier);
		if (!target || (!inApp.has(target) && !isDataModule(target))) return [];
		return origins(target, name, 0);
	};

	// Writes made while modules load, first: what any module then does with the value is judged without its literal.
	const judgeAtLoad = async (importer: string, facts: ModuleCallReach, use: CallReachImportUse) => {
		const found = await originsOf(importer, facts.imports[use.import]!.specifier, use.name);
		for (const origin of found) {
			const path = origin.facts.data && origin.name !== 'default' && use.name !== '*' ? [origin.name, ...use.path] : use.path;
			const literal = origin.facts.data ? dataShape(origin.module) : origin.facts.plainExports![origin.name]!.shape;
			// A write at or below a primitive the literal holds changes nothing of it.
			if (use.name !== '*' && useKeepsLiteral(literal, { ...use, path })) continue;
			const written = entry(origin.module, origin.local);
			const ownKey = use.key && path.length === 1 && !path.includes(PATH_END);
			written.atLoad.push({ module: importer, offset: use.offset, ...(ownKey ? { key: true as const } : {}) });
			written.paths.push(path);
		}
	};

	const judge = async (importer: string, facts: ModuleCallReach, use: CallReachImportUse) => {
		for (const origin of await originsOf(importer, facts.imports[use.import]!.specifier, use.name)) {
			const literal = origin.facts.data ? dataShape(origin.module) : origin.facts.plainExports![origin.name]!.shape;
			const shape = (written.get(`${origin.module}\n${origin.local}`)?.paths ?? []).reduce<PlainShape | null>(forgetAt, literal);
			const path = origin.facts.data && origin.name !== 'default' && use.name !== '*' ? [origin.name, ...use.path] : use.path;
			const whole = use.name === '*' && !origin.facts.data;
			if (use.into) await resolveHanded(importer, use.into, 0);
			const handed = (module: string, into: Into) => handedTo.get(handedKey(module, into)) ?? null;
			if (!whole && useKeepsLiteralThrough(shape, { ...use, path }, importer, handed)) {
				// Kept only because the function it is handed writes it while loading: a write while loading.
				const { atLoad, ...later } = use;
				if (atLoad && use.into && !useKeepsLiteralThrough(shape, { ...later, path }, importer, handed))
					entry(origin.module, origin.local).atLoad.push({ module: importer, offset: use.offset });
				continue;
			}
			if (use.atLoad && use.holder && !whole) {
				const holders =
					'local' in use.holder
						? [{ module: importer, local: use.holder.local }]
						: (await originsOf(importer, use.holder.specifier, use.holder.name)).map((held) => ({ module: held.module, local: held.local }));
				if (holders.length > 0) {
					entry(origin.module, origin.local).heldBy.push(...holders);
					continue;
				}
			}
			record(origin.module, origin.local, { module: importer, offset: use.offset, how: use.how });
		}
	};

	// A module importing a Node built-in never runs in a page: the build refuses it there.
	const pageFiles = files.flatMap((file) => {
		const facts = moduleCallReachOf(file);
		return facts && !facts.imports.some((record) => isNodeBuiltinSpecifier(record.specifier)) ? [{ file, facts }] : [];
	});
	for (const { file, facts } of pageFiles)
		for (const use of facts.importUses ?? []) if (use.atLoad && use.how === 'write') await judgeAtLoad(file, facts, use);
	for (const { file, facts } of pageFiles) {
		if (facts.unparsed) anywhere ??= { module: file, offset: 0, how: 'opaque-import' };
		const opaque = facts.opaqueImports?.[0];
		if (opaque !== undefined) anywhere ??= { module: file, offset: opaque, how: 'opaque-import' };
		for (const use of facts.importUses ?? []) if (!use.atLoad || use.how !== 'write') await judge(file, facts, use);
	}

	return (moduleId, exportName) => {
		if (!inApp.has(moduleId) && !isDataModule(moduleId))
			return { module: moduleId, offset: 0, how: 'dependency' };
		if (anywhere) return anywhere;
		const facts = moduleCallReachOf(moduleId);
		const local = facts?.data ? 'default' : facts?.plainExports?.[exportName]?.local;
		const found = local === undefined ? undefined : written.get(`${moduleId}\n${local}`);
		if (!found) return null;
		if (found.after) return found.after;
		if (found.atLoad.length === 0 && found.heldBy.length === 0) return null;
		const first = found.atLoad[0] ?? { module: found.heldBy[0]!.module, offset: 0 };
		return { ...first, how: 'write', atLoad: found.atLoad, heldBy: found.heldBy };
	};
}

const isAppFile = (id: string, root: string) =>
	id.startsWith(`${root}/`) &&
	!id.includes('\0') &&
	!id.includes('?') &&
	!id.slice(root.length + 1).split('/').some((part) => part.startsWith('.') || part === 'node_modules') &&
	(SCRIPT_FILE.test(id) || TSRX_SOURCE_FILE.test(id));

// Files are read through their facts; a module with no file of its own (a generated entry) through the build's loader.
async function appGraph(
	context: AppGraphContext,
	entries: readonly string[],
	root: string,
): Promise<{ readonly files: string[]; readonly unread: string | null }> {
	const seen = new Set<string>();
	const files: string[] = [];
	let unread: string | null = null;
	const follow = async (id: string, specifiers: readonly string[]) => {
		const targets = await Promise.all(specifiers.map((specifier) => resolveImport(context, id, specifier)));
		await Promise.all(targets.map((target) => (target ? visit(target) : undefined)));
	};
	const visit = async (id: string): Promise<void> => {
		if (seen.has(id) || isDataModule(id)) return;
		seen.add(id);
		// A variant of an app file (`page.tsrx?query`) is that file compiled another way: its own imports are the file's.
		const file = id.split('?')[0]!;
		if (file !== id && isAppFile(file, root)) return visit(file);
		const facts = id.includes('\0') || file !== id ? undefined : moduleCallReachOf(id);
		if (facts) {
			if (isAppFile(id, root)) files.push(id);
			const specifiers = facts.imports.map((record) => record.specifier).filter((specifier) => !isNodeBuiltinSpecifier(specifier));
			return follow(id, [...specifiers, ...(facts.workerStarts ?? [])]);
		}
		const info = context.load ? await context.load({ id }) : null;
		if (!info) {
			unread ??= id;
			return;
		}
		await Promise.all([...info.importedIds, ...info.dynamicallyImportedIds].map(visit));
	};
	await Promise.all(entries.map(visit));
	return { files: files.sort(), unread };
}

const dataShapes = new Map<string, PlainShape | null>();

// What a data module holds, from the parsed file: objects and arrays by their keys, everything else a primitive.
function dataShape(file: string): PlainShape | null {
	if (dataShapes.has(file)) return dataShapes.get(file)!;
	let shape: PlainShape | null;
	try {
		shape = shapeOfData(JSON.parse(readFileSync(file, 'utf8')));
	} catch {
		shape = null;
	}
	dataShapes.set(file, shape);
	return shape;
}

function shapeOfData(value: unknown): PlainShape {
	if (value === null || typeof value !== 'object') return 0;
	const shape: Record<string, PlainShape> = Object.create(null);
	for (const [key, inner] of Object.entries(value)) shape[key] = shapeOfData(inner);
	if (Array.isArray(value)) shape.length = 0;
	return shape;
}
