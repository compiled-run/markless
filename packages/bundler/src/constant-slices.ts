// Generated client code that reads a slice of an imported constant (`art.shots.boxes[i]`) imports
// that slice alone, so a browser module never downloads the rest of a large data module.
import { evaluateModuleConstants } from '@markless/compiler';
import type { Plugin } from 'vite';
import type { ImportDeclarationSpecifier, Node, SourceFile, Span } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { moduleExportName, parseModule } from './parse-module.ts';
import { isWriteTarget } from './write-target.ts';
import { PACK_COST_MODEL } from './build/pack-cost-model.ts';
import type { ModuleSources } from './module-sources.ts';
import { MARKLESS_VIRTUAL_PREFIX } from './source-module.ts';
import { normalizeVirtualId } from './virtual-ids.ts';

const SLICE_PREFIX = `${MARKLESS_VIRTUAL_PREFIX}constant-slice:`;
const SLICED_MODULE =
	/^\0virtual:markless:(?:symbol|symbol-bundle|render-data|render-data-served):|[?&]markless-render-data(?:[&#]|$)/;
const AUTHORED_IMPORT = /\bimport\s*\{[^}]*\}\s*from\s*["'](?!@markless\/|virtual:)/;
const PLAIN_SCRIPT_FILE = /\.[cm]?[jt]sx?$/;
const MUTATING_METHODS = new Set([
	'push',
	'pop',
	'shift',
	'unshift',
	'splice',
	'sort',
	'reverse',
	'fill',
	'copyWithin',
	'set',
	'add',
	'delete',
	'clear',
]);

type Edit = { start: number; end: number; text: string };

const evaluated = new Map<
	string,
	{ source: string; constants: Readonly<Record<string, unknown>> }
>();

type ReadText = (file: string) => Promise<string | undefined>;

async function moduleConstants(
	file: string,
	readText: ReadText,
): Promise<Readonly<Record<string, unknown>>> {
	const source = await readText(file);
	if (source === undefined) return {};
	const cached = evaluated.get(file);
	if (cached?.source === source) return cached.constants;
	const constants = evaluateModuleConstants({ filename: file, source });
	evaluated.set(file, { source, constants });
	return constants;
}

export function constantSliceId(
	file: string,
	exportName: string,
	path: ReadonlyArray<string | number>,
) {
	return `${SLICE_PREFIX}${encodeURIComponent(file)}:${encodeURIComponent(exportName)}:${encodeURIComponent(JSON.stringify(path))}`;
}

/** The file a slice module holds a value of, or nothing for any other module. */
export function slicedFile(id: string): string | undefined {
	const named = normalizeVirtualId(id);
	return named.startsWith(SLICE_PREFIX)
		? decodeURIComponent(named.slice(SLICE_PREFIX.length).split(':')[0]!)
		: undefined;
}

function sliceAt(value: unknown, path: ReadonlyArray<string | number>): unknown {
	let current = value;
	for (const segment of path) current = (current as Record<string | number, unknown>)[segment];
	return current;
}

// Only data JSON spells exactly ships as a slice: an undefined field or a non-finite number would change shape.
function plainJson(value: unknown): boolean {
	if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
	if (typeof value === 'number') return Number.isFinite(value) && !Object.is(value, -0);
	if (Array.isArray(value)) return value.every(plainJson);
	if (typeof value === 'object')
		return (
			Object.getPrototypeOf(value) === Object.prototype &&
			Object.values(value).every(plainJson)
		);
	return false;
}

type Reference = {
	/** The local, then each member read off it that the value has. */
	readonly chain: readonly Span[];
	readonly path: ReadonlyArray<string | number>;
};

/** Every use of an imported constant as the root of a member chain, or null when one needs the whole value. */
function references(
	file: SourceFile,
	specifier: ImportDeclarationSpecifier,
	value: unknown,
): Reference[] | null {
	const found: Reference[] = [];
	for (const { node } of file.bindingOf(specifier.local)?.references ?? []) {
		const chain: Node[] = [node];
		const path: Array<string | number> = [];
		let current = value;
		let top: Node = node;
		let above = file.parentOf(top);
		for (;;) {
			if (is.Wrapper(above)) {
				top = above;
			} else {
				const key = above ? memberKey(above, top) : undefined;
				if (key === undefined || !current || typeof current !== 'object') break;
				if (!Object.hasOwn(current, key)) break;
				current = (current as Record<string | number, unknown>)[key];
				path.push(key);
				top = above!;
				chain.push(top);
			}
			above = file.parentOf(top);
		}
		while (is.Wrapper(above) || above?.type === 'ChainExpression') {
			top = above;
			above = file.parentOf(top);
		}
		if (path.length === 0 || isWriteTarget(file, top) || callsMutatingMethod(above, top))
			return null;
		found.push({ chain, path });
	}
	return found;
}

function memberKey(member: Node, object: Node): string | number | undefined {
	if (member.type !== 'MemberExpression' || member.object !== object) return undefined;
	const { property } = member;
	if (!member.computed) return property.type === 'Identifier' ? property.name : undefined;
	return is.StringLiteral(property) || is.NumericLiteral(property) ? property.value : undefined;
}

function callsMutatingMethod(above: Node | null, target: Node): boolean {
	return (
		above?.type === 'MemberExpression' &&
		above.object === target &&
		!above.computed &&
		above.property.type === 'Identifier' &&
		MUTATING_METHODS.has(above.property.name)
	);
}

// Slices replace the whole value when they ship fewer bytes, counting each read's property path they
// drop, or when the whole would not fit one chunk.
function slicingPays(
	value: unknown,
	roots: ReadonlyArray<ReadonlyArray<string | number>>,
	droppedPathBytes: number,
	maxModuleBytes: number,
): boolean {
	const sliced = roots.reduce(
		(sum, path) =>
			sum +
			JSON.stringify(sliceAt(value, path)).length +
			PACK_COST_MODEL.packedModuleWrapperBytes,
		0,
	);
	// A data module renders a little larger than its value's JSON: docs term-art.ts 30,511 B for 30,044.
	const whole = JSON.stringify(value).length * 1.015 + PACK_COST_MODEL.packedModuleWrapperBytes;
	return sliced - droppedPathBytes < whole || whole > maxModuleBytes;
}

/** The module with each imported constant it reads only in slices narrowed to those slices, or null when nothing narrows. */
export async function narrowConstantImports(
	code: string,
	resolve: (specifier: string) => Promise<string | null>,
	readText: ReadText,
	maxModuleBytes = Infinity,
): Promise<{ readonly code: string; readonly files: ReadonlyArray<string> } | null> {
	if (!AUTHORED_IMPORT.test(code)) return null;
	const { file: parsed, program, errors } = parseModule(code);
	if (errors.length) return null;
	const edits: Edit[] = [];
	const sliceImports: string[] = [];
	const files: string[] = [];
	const sliceLocals = new Map<string, string>();
	for (const statement of program.body) {
		if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') continue;
		const specifier = statement.source.value;
		if (specifier.startsWith('@markless/') || specifier.startsWith('virtual:')) continue;
		const named = statement.specifiers.filter(is.ImportSpecifier);
		if (named.length === 0) continue;
		const file = await resolve(specifier);
		if (!file || !PLAIN_SCRIPT_FILE.test(file)) continue;
		const constants = await moduleConstants(file, readText);
		const kept: ImportDeclarationSpecifier[] = [];
		for (const entry of statement.specifiers) {
			const exportName =
				entry.type === 'ImportSpecifier' ? moduleExportName(entry.imported) : undefined;
			const local = entry.local.name;
			const value = exportName !== undefined ? constants[exportName] : undefined;
			const uses =
				exportName !== undefined &&
				Object.hasOwn(constants, exportName) &&
				value &&
				typeof value === 'object'
					? references(parsed, entry, value)
					: null;
			const paths = uses
				? [
						...new Map(
							uses.map((use) => [JSON.stringify(use.path), use.path]),
						).values(),
					].sort((left, right) => left.length - right.length)
				: [];
			const roots = paths.filter(
				(path, index) =>
					!paths
						.slice(0, index)
						.some((shorter) => shorter.every((segment, at) => path[at] === segment)),
			);
			if (
				!uses ||
				roots.some((path) => !plainJson(sliceAt(value, path))) ||
				!slicingPays(
					value,
					roots,
					uses.reduce((sum, use) => {
						const root = roots.find((path) =>
							path.every((segment, at) => use.path[at] === segment),
						)!;
						const { start, end } = use.chain[root.length]!;
						return sum + end - start - local.length;
					}, 0),
					maxModuleBytes,
				)
			) {
				kept.push(entry);
				continue;
			}
			for (const use of uses) {
				const root = roots.find((path) =>
					path.every((segment, at) => use.path[at] === segment),
				)!;
				const id = constantSliceId(file, exportName!, root);
				let name = sliceLocals.get(id);
				if (!name) {
					name = `marklessConstantSlice${sliceLocals.size}`;
					sliceLocals.set(id, name);
					sliceImports.push(`import ${name} from ${JSON.stringify(id)};`);
				}
				const node = use.chain[root.length]!;
				edits.push({ start: node.start, end: node.end, text: name });
			}
			if (!files.includes(file)) files.push(file);
		}
		if (kept.length === named.length && kept.length === statement.specifiers.length) continue;
		const remaining = kept.map((entry) => code.slice(entry.start, entry.end));
		edits.push({
			start: statement.start,
			end: statement.end,
			text: remaining.length
				? `import ${kept.some((entry) => entry.type === 'ImportSpecifier') ? `{ ${remaining.join(', ')} }` : remaining.join(', ')} from ${JSON.stringify(specifier)};`
				: '',
		});
	}
	if (sliceImports.length === 0) return null;
	let out = code;
	for (const edit of edits.sort((left, right) => right.start - left.start))
		out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
	return { code: `${sliceImports.join('\n')}\n${out}`, files };
}

export function constantSlicesPlugin(sources: ModuleSources): Plugin {
	return {
		name: 'markless:constant-slices',
		// After the Markless plugin, which turns a render-data source request's .tsui into its module,
		// and before Vite's import analysis, which must see the slice imports this adds.
		enforce: 'post',
		applyToEnvironment(environment) {
			return environment.config.consumer === 'client';
		},
		buildEnd() {
			if (this.environment?.mode !== 'dev') evaluated.clear();
		},
		resolveId: {
			// A dev request names the resolved id, partly decoded.
			filter: { id: /^\0?virtual:markless:constant-slice:/ },
			handler(source) {
				return `\0${normalizeVirtualId(source)}`;
			},
		},
		load: {
			filter: { id: /^\0virtual:markless:constant-slice:/ },
			async handler(id) {
				const [file, exportName, path] = id
					.slice(1 + SLICE_PREFIX.length)
					.split(':')
					.map(decodeURIComponent) as [string, string, string];
				this.addWatchFile(file);
				const at = JSON.parse(path) as Array<string | number>;
				const constants = await moduleConstants(file, (name) => sources.textOf(this, name));
				if (!Object.hasOwn(constants, exportName)) return 'export default undefined;';
				const value = sliceAt(constants[exportName], at);
				const json = JSON.stringify(value);
				const limitKb = this.environment?.config.build.chunkSizeWarningLimit;
				// A slice bigger than one chunk may be is its parts, each its own module the packer can place apart.
				if (
					limitKb === undefined ||
					json.length <= limitKb * 1000 ||
					!value ||
					typeof value !== 'object'
				)
					return `export default ${json};`;
				const keys = Array.isArray(value)
					? value.map((_, index) => index)
					: Object.keys(value);
				const parts = keys.map(
					(key, index) =>
						`import marklessSlicePart${index} from ${JSON.stringify(constantSliceId(file, exportName, [...at, key]))};`,
				);
				const body = Array.isArray(value)
					? `[${keys.map((_, index) => `marklessSlicePart${index}`).join(',')}]`
					: `{${keys.map((key, index) => `${JSON.stringify(key)}:marklessSlicePart${index}`).join(',')}}`;
				return `${parts.join('\n')}\nexport default ${body};`;
			},
		},
		transform: {
			filter: { id: SLICED_MODULE },
			async handler(code, id) {
				const limitKb = this.environment?.config.build.chunkSizeWarningLimit;
				const narrowed = await narrowConstantImports(
					code,
					async (specifier) => {
						const resolved = await this.resolve(specifier, id, { skipSelf: true });
						return resolved && !resolved.external ? resolved.id.split('?')[0]! : null;
					},
					(file) => sources.textOf(this, file),
					limitKb === undefined ? Infinity : limitKb * 1000,
				);
				if (!narrowed) return null;
				for (const file of narrowed.files) this.addWatchFile(file);
				return { code: narrowed.code, map: null };
			},
		},
	};
}
