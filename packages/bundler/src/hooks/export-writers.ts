import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'pathe';
import {
	useKeepsLiteral,
	type CallReachImportUse,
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

const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;
const LONGEST_CHAIN = 64;

/**
 * Every use any app module makes of what it imports, judged against the literal it reaches: the app's modules are
 * every script under `root` outside `node_modules`, dot folders and `skip`, in path order, so the answer depends only
 * on the files; one that imports a Node built-in is left out, since no page runs it. A module reached by a name no
 * specifier states, or one that does not parse, may write into anything.
 */
export async function exportWritersOf(
	context: LinkResolveContext,
	root: string,
	skip: readonly string[],
): Promise<ExportWriters> {
	const files = appScripts(root, new Set(skip));
	const inApp = new Set(files);
	const written = new Map<string, ExportWriter>();
	let anywhere: ExportWriter | null = null;
	const record = (module: string, local: string, writer: ExportWriter) => {
		const key = `${module}\n${local}`;
		if (!written.has(key)) written.set(key, writer);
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

	const judge = async (importer: string, facts: ModuleCallReach, use: CallReachImportUse) => {
		const specifier = facts.imports[use.import]!.specifier;
		// A Node built-in is no module of the app, and resolving one from a Node-only script would look like page code.
		if (isNodeBuiltinSpecifier(specifier)) return;
		const target = await resolveImport(context, importer, specifier);
		if (!target || (!inApp.has(target) && !isDataModule(target))) return;
		for (const origin of await origins(target, use.name, 0)) {
			const shape = origin.facts.data ? dataShape(origin.module) : origin.facts.plainExports![origin.name]!.shape;
			const path = origin.facts.data && origin.name !== 'default' && use.name !== '*' ? [origin.name, ...use.path] : use.path;
			const whole = use.name === '*' && !origin.facts.data;
			if (!whole && useKeepsLiteral(shape, { ...use, path })) continue;
			record(origin.module, origin.local, { module: importer, offset: use.offset, how: use.how });
		}
	};

	for (const file of files) {
		const facts = moduleCallReachOf(file);
		// A module importing a Node built-in never runs in a page: the build refuses it there.
		if (!facts || facts.imports.some((record) => isNodeBuiltinSpecifier(record.specifier)))
			continue;
		if (facts.unparsed) anywhere ??= { module: file, offset: 0, how: 'opaque-import' };
		const opaque = facts.opaqueImports?.[0];
		if (opaque !== undefined) anywhere ??= { module: file, offset: opaque, how: 'opaque-import' };
		for (const use of facts.importUses ?? []) await judge(file, facts, use);
	}

	return (moduleId, exportName) => {
		if (!inApp.has(moduleId) && !isDataModule(moduleId))
			return { module: moduleId, offset: 0, how: 'dependency' };
		if (anywhere) return anywhere;
		const facts = moduleCallReachOf(moduleId);
		const local = facts?.data ? 'default' : facts?.plainExports?.[exportName]?.local;
		return local === undefined ? null : (written.get(`${moduleId}\n${local}`) ?? null);
	};
}

function appScripts(root: string, skip: ReadonlySet<string>): string[] {
	const found: string[] = [];
	const walk = (dir: string) => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
			const path = join(dir, entry.name);
			if (entry.isDirectory()) {
				if (!skip.has(path)) walk(path);
			} else if (entry.isFile() && (SCRIPT_FILE.test(entry.name) || TSRX_SOURCE_FILE.test(entry.name)))
				found.push(path);
		}
	};
	walk(root);
	return found.sort();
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
