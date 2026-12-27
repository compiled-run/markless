import {
	analyzeModuleFunctionExports,
	type ModuleFunctionExports,
	type SemanticModuleImport,
	type UnlinkedFunctionExport,
} from '@markless/compiler';
import type { LinkResolveContext } from '../link-driver.ts';
import type { ModuleSources } from '../module-sources.ts';
import type { TransformTsrxModuleInput } from '../types.ts';
import { TSRX_SOURCE_FILE, pathname } from '../virtual-ids.ts';

type FunctionWrites = NonNullable<TransformTsrxModuleInput['importedFunctionWrites']>;

type ExportFacts = FunctionWrites[string][string];

const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;
const WHOLE = '*';
const analyzed = new Map<
	string,
	{ readonly source: string; readonly exports: ModuleFunctionExports }
>();

/**
 * Write facts of the names a module imports from each of these project modules, by specifier, followed through the
 * modules that only pass a name on. A package gets none, so its calls stay assumed.
 */
export async function importedFunctionWrites(
	context: LinkResolveContext,
	sources: ModuleSources,
	importer: string,
	specifiers: Iterable<string>,
	imports: ReadonlyArray<SemanticModuleImport>,
): Promise<FunctionWrites> {
	const reader = new ExportReader(context, sources);
	const writes: Record<string, FunctionWrites[string]> = {};
	await Promise.all(
		[...new Set(specifiers)].map(async (specifier) => {
			const file = await reader.fileOf(specifier, importer);
			const names = new Set(
				imports
					.filter(({ source, typeOnly }) => source === specifier && !typeOnly)
					.map(({ importedName, kind }) => (kind === 'namespace' ? WHOLE : (importedName ?? 'default'))),
			);
			writes[specifier] = !file
				? {}
				: names.has(WHOLE)
					? await reader.all(file, [])
					: await reader.named(file, names, []);
		}),
	);
	return writes;
}

/** Follows an export to the module that declares it. `trail` holds the names being followed, so modules that import each other end. */
class ExportReader {
	readonly #context: LinkResolveContext;
	readonly #sources: ModuleSources;

	constructor(context: LinkResolveContext, sources: ModuleSources) {
		this.#context = context;
		this.#sources = sources;
	}

	async named(
		file: string,
		names: Iterable<string>,
		trail: ReadonlyArray<string>,
	): Promise<FunctionWrites[string]> {
		const found: Record<string, ExportFacts> = {};
		for (const name of names) {
			const facts = await this.#export(file, name, trail);
			if (facts) found[name] = facts;
		}
		return found;
	}

	async all(file: string, trail: ReadonlyArray<string>): Promise<FunctionWrites[string]> {
		return this.named(file, await this.#namesOf(file, new Set()), trail);
	}

	async #namesOf(file: string, seen: Set<string>): Promise<ReadonlySet<string>> {
		seen.add(file);
		const exports = await this.#read(file);
		const names = new Set(exports ? Object.keys({ ...exports.writes, ...exports.passedOn }) : []);
		for (const specifier of exports?.passedOnWhole ?? []) {
			const from = await this.fileOf(specifier, file);
			if (!from || seen.has(from)) continue;
			for (const name of await this.#namesOf(from, seen)) if (name !== 'default') names.add(name);
		}
		return names;
	}

	async #export(file: string, name: string, trail: ReadonlyArray<string>): Promise<ExportFacts | null> {
		const step = `${name} ${file}`;
		if (trail.includes(step)) return null;
		const on = [...trail, step];
		const exports = await this.#read(file);
		if (!exports) return null;
		if (Object.hasOwn(exports.writes, name)) return exports.writes[name]!;
		if (Object.hasOwn(exports.passedOn, name)) return this.#link(exports.passedOn[name]!, file, on);
		if (name === 'default') return null;
		for (const specifier of exports.passedOnWhole) {
			const from = await this.fileOf(specifier, file);
			const facts = from && (await this.#export(from, name, on));
			if (facts) return facts;
		}
		return null;
	}

	async #link(
		exported: UnlinkedFunctionExport,
		file: string,
		trail: ReadonlyArray<string>,
	): Promise<ExportFacts | null> {
		if ('members' in exported) {
			const members: Record<string, ExportFacts> = {};
			for (const [name, member] of Object.entries(exported.members)) {
				const facts = await this.#link(member, file, trail);
				if (facts) members[name] = facts;
			}
			return Object.keys(members).length > 0 ? { members } : null;
		}
		if (!('from' in exported)) return exported;
		const from = await this.fileOf(exported.from.specifier, file);
		if (!from) return null;
		let [name, path]: [string | undefined, ReadonlyArray<string>] = [exported.from.name, exported.path ?? []];
		if (name === WHOLE) {
			if (path.length === 0) {
				const step = `${WHOLE} ${from}`;
				return trail.includes(step) ? null : { members: await this.all(from, [...trail, step]) };
			}
			[name, ...path] = path;
		}
		let facts = await this.#export(from, name!, trail);
		for (const key of path)
			facts = facts && 'members' in facts && Object.hasOwn(facts.members, key) ? facts.members[key]! : null;
		return facts;
	}

	/** The project file a specifier stands for. */
	async fileOf(specifier: string, importer: string): Promise<string | undefined> {
		const resolved = await this.#context.resolve(specifier, importer, { skipSelf: true });
		const id = typeof resolved === 'string' ? resolved : resolved?.id;
		const file = id && pathname(String(id));
		if (!file || (!TSRX_SOURCE_FILE.test(file) && !SCRIPT_FILE.test(file))) return undefined;
		return file.includes('/node_modules/') ? undefined : file;
	}

	async #read(file: string): Promise<ModuleFunctionExports | undefined> {
		const source = await this.#sources.textOf(this.#context, file);
		if (source === undefined) return undefined;
		this.#context.addWatchFile?.(file);
		const cached = analyzed.get(file);
		if (cached?.source === source) return cached.exports;
		const exports = analyzeModuleFunctionExports({ filename: file, source });
		analyzed.set(file, { source, exports });
		return exports;
	}
}

/** The imported modules a compile asked for write facts of that its input does not carry yet. */
export function missingFunctionWriteSources(
	requests: ReadonlyArray<string> | undefined,
	known: FunctionWrites | undefined,
): string[] {
	return [...new Set(requests ?? [])].filter((source) => !known || !Object.hasOwn(known, source));
}
