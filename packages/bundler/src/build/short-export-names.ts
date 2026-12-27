import { dirname, join, normalize } from 'pathe';
import { RolldownMagicString, type Plugin } from 'rolldown';
import {
	walk,
	type Expression,
	type Identifier,
	type ImportExpression,
	type ModuleExportName,
	type Node,
	type SourceFile,
	type Span,
	type Visitors,
} from '@markless/yuku/yuku';
import { isIdentifierName, unwrap } from '@markless/yuku/yuku/utils';
import { moduleExportName, parseChunkCode, staticSpecifier } from './chunk-ast.ts';
import { everyChunkArrived, watchRenderChunkFailures } from './render-barrier.ts';
import { runChunkTask } from './chunk-workers.ts';
import { PACK_LOAD, PACK_LOADER_PREFIX } from './pack-loader-names.ts';

// Packs keep Rolldown's unminified cross-chunk names so a name never depends on emission order;
// this pass shortens each to a prefix of a hash of that name, unique within its own chunk.

export type ShortNameChunk = {
	readonly fileName: string;
	readonly code: string;
	readonly exports: readonly string[];
	readonly isEntry?: boolean;
	readonly isDynamicEntry?: boolean;
	/** Export names an entry or dynamic entry must keep: its facade module's own exports. */
	readonly signature?: readonly string[] | undefined;
	/** A facade an earlier pass collapsed into its pack; it is dropped from the bundle. */
	readonly removed?: boolean;
};

export type ShortNamePlan = {
	readonly renames: ReadonlyMap<string, ReadonlyMap<string, string>>;
	readonly edits: ReadonlyMap<string, readonly Edit[]>;
	readonly pruned: ReadonlyMap<string, ReadonlySet<string>>;
	/** Per chunk file name: its export names once the edits apply. */
	readonly exports: ReadonlyMap<string, readonly string[]>;
};

type Edit = { readonly start: number; readonly end: number; readonly source: string };
type NameSpan = Span & { readonly name: string };
type Reference = {
	readonly chunk: string;
	readonly target: string;
	readonly name: string;
	readonly node: Span;
	readonly shorthand: boolean;
	readonly removed: boolean;
};
type OwnExport = {
	readonly name: string;
	readonly node: Span;
	readonly local: Span;
	readonly shorthand: boolean;
	// A plain `export{...}` clause, which can drop names; a re-export clause cannot.
	readonly clause: Span | undefined;
};

/** What one chunk's code says about its cross-chunk names; plain data, so a chunk worker can read it. */
export type ShortNameChunkFacts =
	| { readonly errors: true }
	| {
			readonly errors: false;
			readonly imports: readonly {
				readonly source: string | undefined;
				readonly exportAll: boolean;
				// Undefined: a default or namespace specifier, which reads every name.
				readonly specifiers: readonly (
					| ({ readonly name: string; readonly shorthand: boolean } & Span)
					| undefined
				)[];
			}[];
			readonly pins: readonly string[];
			readonly exports: readonly {
				readonly source: string | undefined;
				readonly reExport: boolean;
				readonly clause: Span;
				readonly specifiers: readonly {
					readonly local: NameSpan;
					readonly exported: NameSpan;
					readonly shorthand: boolean;
				}[];
			}[];
			readonly dynamicImports: readonly {
				readonly source: string;
				readonly members: readonly NameSpan[] | undefined;
			}[];
			readonly words: readonly string[];
			readonly strings: readonly string[];
	  };

const MIN_LENGTH = 2;
// Later bundle passes find the Vite preload helper by these export names in importers.
const READ_BY_LATER_PASSES = /^(?:__vitePreload|init_preload_helper)$/;
// A symbol init a runtime import() may call once a later pass gives it its canonical name.
const SYMBOL_INIT = /^init__virtual_markless_symbol/;
const START = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_$';
const PART = `${START}0123456789`;
const WORD = /[A-Za-z_$][\w$]*/g;
const RESERVED = new Set(
	'await break case catch class const continue debugger default delete do else enum eval export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch then this throw true try typeof undefined var void while with yield arguments'.split(
		' ',
	),
);

export function shortNameChunkFacts(fileName: string, code: string): ShortNameChunkFacts {
	const { file, program, errors } = parseChunkCode(fileName, code);
	if (errors.length) return { errors: true };
	const imports: Extract<ShortNameChunkFacts, { errors: false }>['imports'][number][] = [];
	const exports: Extract<ShortNameChunkFacts, { errors: false }>['exports'][number][] = [];
	for (const node of program.body) {
		if (node.type === 'ExportAllDeclaration')
			imports.push({ source: node.source.value, exportAll: true, specifiers: [] });
		else if (node.type === 'ImportDeclaration')
			imports.push({
				source: node.source.value,
				exportAll: false,
				specifiers: node.specifiers.map((specifier) =>
					specifier.type === 'ImportSpecifier'
						? {
								...nameSpan(specifier.imported),
								shorthand: specifier.imported.start === specifier.local.start,
							}
						: undefined,
				),
			});
		else if (node.type === 'ExportNamedDeclaration' && !node.declaration)
			exports.push({
				source: node.source?.value,
				reExport: !!node.source,
				clause: { start: node.start, end: node.end },
				specifiers: node.specifiers.map(({ local, exported }) => ({
					local: nameSpan(local),
					exported: nameSpan(exported),
					shorthand: local.start === exported.start,
				})),
			});
	}
	// A declaration's own names, which no clause can rename.
	const pins = file.exports.flatMap(({ node, name, specifier }) =>
		node.type !== 'ExportSpecifier' && specifier === null && name !== null ? [name] : [],
	);
	return { errors: false, imports, pins, exports, ...scanReads(file) };
}

export function planShortExportNames(
	chunks: readonly ShortNameChunk[],
	factsOf: (chunk: ShortNameChunk) => ShortNameChunkFacts = (chunk) =>
		shortNameChunkFacts(chunk.fileName, chunk.code),
): ShortNamePlan {
	const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
	const references: Reference[] = [];
	const own = new Map<string, OwnExport[]>();
	const pinned = new Map<string, Set<string>>();
	const opaque = new Set<string>();
	const words = new Set<string>();
	const escaping = new Set<string>();
	const strings: string[] = [];
	const pin = (fileName: string, name: string) => {
		const set = pinned.get(fileName) ?? new Set();
		set.add(name);
		pinned.set(fileName, set);
	};
	for (const chunk of chunks) {
		const facts = factsOf(chunk);
		if (facts.errors)
			return { renames: new Map(), edits: new Map(), pruned: new Map(), exports: new Map() };
		const removed = !!chunk.removed;
		const exports: OwnExport[] = [];
		for (const item of facts.imports) {
			const target = targetOf(chunk.fileName, item.source, byName);
			if (!target) continue;
			if (item.exportAll) {
				opaque.add(target);
				continue;
			}
			for (const specifier of item.specifiers) {
				if (!specifier) {
					opaque.add(target);
					continue;
				}
				references.push({
					chunk: chunk.fileName,
					target,
					name: specifier.name,
					node: specifier,
					shorthand: specifier.shorthand,
					removed,
				});
			}
		}
		for (const name of facts.pins) pin(chunk.fileName, name);
		for (const item of facts.exports) {
			const target = item.reExport
				? targetOf(chunk.fileName, item.source, byName)
				: undefined;
			for (const specifier of item.specifiers) {
				const { local, exported, shorthand } = specifier;
				if (item.reExport) {
					if (target)
						references.push({
							chunk: chunk.fileName,
							target,
							name: local.name,
							node: local,
							shorthand,
							removed,
						});
					if (shorthand && target) pin(chunk.fileName, exported.name);
					else
						exports.push({
							name: exported.name,
							node: exported,
							local,
							shorthand: false,
							clause: undefined,
						});
				} else
					exports.push({
						name: exported.name,
						node: exported,
						local,
						shorthand,
						clause: item.clause,
					});
			}
		}
		own.set(chunk.fileName, exports);
		for (const word of facts.words) words.add(word);
		for (const { source, members } of facts.dynamicImports) {
			const target = resolveChunk(chunk.fileName, source, byName);
			if (!target) {
				strings.push(source);
				continue;
			}
			if (!members) {
				escaping.add(target);
				continue;
			}
			for (const node of members)
				references.push({
					chunk: chunk.fileName,
					target,
					name: node.name,
					node,
					shorthand: false,
					removed,
				});
		}
		strings.push(...facts.strings);
	}

	// A chunk named in a string can be imported by a URL built at runtime.
	for (const fileName of namedInStrings(
		strings,
		chunks.map((chunk) => chunk.fileName),
	))
		escaping.add(fileName);
	const renames = new Map<string, Map<string, string>>();
	const pruned = new Map<string, Set<string>>();
	const finalNames = new Map<string, string[]>();
	const survivingReads = new Set(
		references.filter((item) => !item.removed).map((item) => `${item.target}\0${item.name}`),
	);
	for (const chunk of chunks) {
		if (opaque.has(chunk.fileName) || chunk.removed) continue;
		const keep = new Set(pinned.get(chunk.fileName));
		if (chunk.isEntry || chunk.isDynamicEntry) {
			if (!chunk.signature) continue;
			for (const name of chunk.signature) keep.add(name);
		}
		const candidates: string[] = [];
		// The code is the truth: an earlier pass may have rewritten export names the chunk metadata still lists.
		const ownNames = new Set([
			...(own.get(chunk.fileName) ?? []).map((item) => item.name),
			...(pinned.get(chunk.fileName) ?? []),
		]);
		for (const name of ownNames) {
			if (
				keep.has(name) ||
				READ_BY_LATER_PASSES.test(name) ||
				(escaping.has(chunk.fileName) && (words.has(name) || SYMBOL_INIT.test(name)))
			)
				keep.add(name);
			else candidates.push(name);
		}
		const names = shortNames(candidates, keep);
		if (names.size) renames.set(chunk.fileName, names);
		finalNames.set(chunk.fileName, [...ownNames]);
		// Rolldown exported these for chunks since collapsed into loaders that read the bindings directly.
		if (escaping.has(chunk.fileName)) continue;
		const unused = new Set(
			[...ownNames].filter(
				(name) => !keep.has(name) && !survivingReads.has(`${chunk.fileName}\0${name}`),
			),
		);
		if (unused.size) pruned.set(chunk.fileName, unused);
	}
	const code = new Map(chunks.map((chunk) => [chunk.fileName, chunk.code]));

	const edits = new Map<string, Edit[]>();
	const edit = (fileName: string, item: Edit) => {
		const list = edits.get(fileName) ?? [];
		list.push(item);
		edits.set(fileName, list);
	};
	for (const reference of references) {
		const next = renames.get(reference.target)?.get(reference.name);
		if (!next || reference.removed) continue;
		edit(reference.chunk, {
			start: reference.node.start,
			end: reference.node.end,
			source: reference.shorthand ? `${next} as ${reference.name}` : next,
		});
	}
	for (const [fileName, exports] of own) {
		const names = renames.get(fileName) ?? new Map<string, string>();
		const unused = pruned.get(fileName);
		const rewritten = new Set<Span>();
		for (const item of exports) {
			if (!item.clause || !unused?.has(item.name) || rewritten.has(item.clause)) continue;
			rewritten.add(item.clause);
			const kept = exports
				.filter((other) => other.clause === item.clause && !unused.has(other.name))
				.map((other) => {
					const local = code.get(fileName)!.slice(other.local.start, other.local.end);
					const name = names.get(other.name) ?? other.name;
					const exported = isIdentifierName(name) ? name : JSON.stringify(name);
					return local === exported ? local : `${local} as ${exported}`;
				});
			edit(fileName, {
				start: item.clause.start,
				end: item.clause.end,
				source: kept.length ? `export{${kept.join(',')}};` : '',
			});
		}
		for (const item of exports) {
			const next = names.get(item.name);
			if (!next || (item.clause && rewritten.has(item.clause))) continue;
			edit(fileName, {
				start: item.node.start,
				end: item.node.end,
				source: item.shorthand ? `${item.name} as ${next}` : next,
			});
		}
	}
	const exports = new Map(
		[...finalNames].map(([fileName, list]) => [
			fileName,
			list
				.filter((name) => !pruned.get(fileName)?.has(name))
				.map((name) => renames.get(fileName)?.get(name) ?? name),
		]),
	);
	return { renames, edits, pruned, exports };
}

// A name ends in its extension, so each extension occurrence is checked against the names of the lengths that exist:
// searching the strings once per chunk name took 16 s on a 486-page site.
export function namedInStrings(strings: readonly string[], fileNames: readonly string[]): string[] {
	const baseOf = (fileName: string) => fileName.slice(fileName.lastIndexOf('/') + 1);
	const byExtension = new Map<string, Set<string>>();
	const bare: string[] = [];
	for (const fileName of fileNames) {
		const base = baseOf(fileName);
		if (!base.includes('.')) {
			bare.push(base);
			continue;
		}
		const extension = base.slice(base.lastIndexOf('.'));
		const bases = byExtension.get(extension) ?? new Set();
		bases.add(base);
		byExtension.set(extension, bases);
	}
	const found = new Set<string>();
	for (const [extension, bases] of byExtension) {
		const lengths = [...new Set([...bases].map((base) => base.length))];
		for (const value of strings)
			for (
				let at = value.indexOf(extension);
				at !== -1;
				at = value.indexOf(extension, at + 1)
			) {
				const end = at + extension.length;
				for (const length of lengths) {
					if (length > end) continue;
					const candidate = value.slice(end - length, end);
					if (bases.has(candidate)) found.add(candidate);
				}
			}
	}
	if (bare.length) {
		const text = strings.join('\n');
		for (const base of bare) if (text.includes(base)) found.add(base);
	}
	return fileNames.filter((fileName) => found.has(baseOf(fileName)));
}

/** Deterministic: each name is the shortest prefix of its own hash that no other name in the set shares. */
export function shortNames(
	names: readonly string[],
	taken: ReadonlySet<string> = new Set(),
): Map<string, string> {
	const hashes = [...new Set(names)].map((name) => [name, identifierHash(name)] as const);
	hashes.sort(([, a], [, b]) => (a < b ? -1 : a > b ? 1 : 0));
	const result = new Map<string, string>();
	for (let index = 0; index < hashes.length; index++) {
		const [name, hash] = hashes[index]!;
		const shared = Math.max(
			commonPrefix(hash, hashes[index - 1]?.[1] ?? ''),
			commonPrefix(hash, hashes[index + 1]?.[1] ?? ''),
		);
		let length = Math.max(MIN_LENGTH, shared + 1);
		while (
			length < hash.length &&
			(RESERVED.has(hash.slice(0, length)) || taken.has(hash.slice(0, length)))
		)
			length++;
		const next = hash.slice(0, length);
		if (taken.has(next) || RESERVED.has(next) || hash.length === shared)
			throw new Error(
				`Markless could not give cross-chunk export ${name} a unique short name.`,
			);
		result.set(name, next);
	}
	return result;
}

export function shortExportNamesPlugin(
	removedChunks: () => ReadonlySet<string> = () => new Set(),
): Plugin {
	let pending = new Map<
		string,
		{
			chunk: ShortNameChunk;
			facts: Promise<ShortNameChunkFacts>;
			resolve: (result: { code: string; map: string | null } | null) => void;
			reject: (error: unknown) => void;
		}
	>();
	let exports = new Map<string, readonly string[]>();
	const planWhenAnalyzed = async (
		batch: typeof pending,
		options: { readonly sourcemap?: unknown },
	) => {
		pending = new Map();
		try {
			const facts = new Map<string, ShortNameChunkFacts>();
			for (const [fileName, item] of batch) facts.set(fileName, await item.facts);
			const plan = planShortExportNames(
				[...batch.values()].map((item) => item.chunk),
				(chunk) => facts.get(chunk.fileName)!,
			);
			exports = new Map(plan.exports);
			for (const [fileName, item] of batch) {
				const list = plan.edits.get(fileName);
				if (!list?.length) {
					item.resolve(null);
					continue;
				}
				const source = new RolldownMagicString(item.chunk.code);
				for (const change of list)
					source.overwrite(change.start, change.end, change.source);
				item.resolve({
					code: source.toString(),
					map: options.sourcemap ? source.generateMap({ hires: true }).toString() : null,
				});
			}
		} catch (error) {
			for (const item of batch.values()) item.reject(error);
		}
	};
	return {
		name: 'markless-short-export-names',
		options(input) {
			watchRenderChunkFailures(input.plugins);
			return null;
		},
		renderStart() {
			pending = new Map();
			exports = new Map();
		},
		renderChunk(code, chunk, options, meta) {
			const facade = chunk.facadeModuleId ? this.getModuleInfo(chunk.facadeModuleId) : null;
			return new Promise((resolve, reject) => {
				pending.set(chunk.fileName, {
					chunk: {
						fileName: chunk.fileName,
						code,
						exports: [...chunk.exports],
						isEntry: chunk.isEntry,
						isDynamicEntry: chunk.isDynamicEntry,
						signature: facade?.exports,
						removed: removedChunks().has(chunk.fileName),
					},
					facts: handled(runChunkTask('shortNameChunkFacts', chunk.fileName, code)),
					resolve,
					reject,
				});
				const waiting = pending;
				const abandon = () => {
					for (const item of waiting.values()) item.resolve(null);
					waiting.clear();
				};
				if (!everyChunkArrived(meta.chunks, waiting, () => waiting.size, abandon)) return;
				void planWhenAnalyzed(waiting, options);
			});
		},
		renderError(error) {
			for (const item of pending.values()) item.reject(error);
			pending.clear();
		},
		generateBundle: {
			order: 'pre',
			handler(_, bundle) {
				for (const output of Object.values(bundle)) {
					if (output.type !== 'chunk') continue;
					const final = exports.get(output.preliminaryFileName);
					if (final) output.exports = [...final];
				}
			},
		},
	};
}

function targetOf(
	importer: string,
	source: string | undefined,
	chunks: ReadonlyMap<string, ShortNameChunk>,
): string | undefined {
	return source === undefined ? undefined : resolveChunk(importer, source, chunks);
}

function resolveChunk(
	importer: string,
	specifier: string,
	chunks: ReadonlyMap<string, ShortNameChunk>,
): string | undefined {
	if (!specifier.startsWith('.')) return undefined;
	const target = normalize(join(dirname(importer), specifier));
	return chunks.has(target) ? target : undefined;
}

function nameSpan(node: ModuleExportName): NameSpan {
	return { name: moduleExportName(node), start: node.start, end: node.end };
}

// Names code can read by spelling (member and object keys, strings), and the chunks import() hands out.
// Imports the packer wrote itself only ever call a pack loader, so their targets do not escape.
function scanReads(
	file: SourceFile,
): Pick<Extract<ShortNameChunkFacts, { errors: false }>, 'dynamicImports' | 'words' | 'strings'> {
	const words = new Set<string>();
	const strings: string[] = [];
	const dynamicImports: { source: string; members: NameSpan[] | undefined }[] = [];
	const text = (value: string) => {
		collectWords(value, words);
		strings.push(value);
	};
	const key = (node: Node, computed: boolean) => {
		if (node.type === 'Identifier' && !computed) words.add(node.name);
	};
	const visitors: Visitors = {
		ImportDeclaration(_, context) {
			context.skip();
		},
		ExportAllDeclaration(_, context) {
			context.skip();
		},
		ExportNamedDeclaration({ declaration }, context) {
			context.skip();
			if (declaration) walk(declaration, visitors);
		},
		ImportExpression(node, context) {
			context.skip();
			const source = staticSpecifier(node.source);
			if (source === undefined) walk(node.source, visitors);
			else if (!packerImport(file, node))
				dynamicImports.push({ source, members: namespaceReads(file, node)?.map(nameSpan) });
			if (node.options) walk(node.options, visitors);
		},
		CallExpression(node, context) {
			if (!callsPackLoad(node)) return;
			context.skip();
			if (node.arguments[2]) walk(node.arguments[2], visitors);
		},
		MemberExpression: (node) => key(node.property, node.computed),
		Property: (node) => key(node.key, node.computed),
		MethodDefinition: (node) => key(node.key, node.computed),
		PropertyDefinition: (node) => key(node.key, node.computed),
		AccessorProperty: (node) => key(node.key, node.computed),
		Literal({ value }) {
			if (typeof value === 'string') text(value);
		},
		TemplateElement: ({ value }) => text(value.raw),
	};
	walk(file.program, visitors);
	return { dynamicImports, words: [...words], strings };
}

function callsPackLoad(node: Node | null): boolean {
	return (
		node?.type === 'CallExpression' &&
		node.callee.type === 'Identifier' &&
		node.callee.name === PACK_LOAD
	);
}

// The callback `import(x).then(<callback>)` runs, when it is the call's only argument.
function thenCallback(file: SourceFile, node: ImportExpression): Node | undefined {
	const member = file.parentOf(node);
	if (
		member?.type !== 'MemberExpression' ||
		member.computed ||
		member.property.type !== 'Identifier' ||
		member.property.name !== 'then'
	)
		return undefined;
	const call = file.parentOf(member);
	return call?.type === 'CallExpression' && call.callee === member && call.arguments.length === 1
		? call.arguments[0]
		: undefined;
}

// The names Rolldown's `import(x).then(m=>(m.init(),m.name))` reads; undefined when the chunk escapes.
function namespaceReads(file: SourceFile, node: ImportExpression): Identifier[] | undefined {
	const callback = thenCallback(file, node);
	if (callback?.type !== 'ArrowFunctionExpression' || callback.params.length !== 1)
		return undefined;
	const [param] = callback.params;
	if (param?.type !== 'Identifier' || callback.body.type === 'BlockStatement') return undefined;
	const body = unwrap(callback.body);
	const reads: Identifier[] = [];
	for (const expression of body.type === 'SequenceExpression' ? body.expressions : [body]) {
		const member: Expression =
			expression.type === 'CallExpression' && !expression.arguments.length
				? expression.callee
				: expression;
		if (
			member.type !== 'MemberExpression' ||
			member.computed ||
			member.object.type !== 'Identifier' ||
			member.object.name !== param.name ||
			member.property.type !== 'Identifier'
		)
			return undefined;
		reads.push(member.property);
	}
	return reads;
}

function packerImport(file: SourceFile, node: ImportExpression): boolean {
	const parent = file.parentOf(node);
	const grandparent = parent && file.parentOf(parent);
	// load("./pack.js","<loader>",()=>import("./pack.js"))
	if (parent?.type === 'ArrowFunctionExpression') return callsPackLoad(grandparent);
	// import("./pack.js").then(module=>module.<loader>())
	const callback = thenCallback(file, node);
	if (callback) {
		const call = callback.type === 'ArrowFunctionExpression' ? callback.body : undefined;
		const callee = call?.type === 'CallExpression' ? call.callee : undefined;
		return (
			callee?.type === 'MemberExpression' &&
			!callee.computed &&
			callee.property.type === 'Identifier' &&
			callee.property.name.startsWith(PACK_LOADER_PREFIX)
		);
	}
	// for(const pack of[import("./a.js"),...])pack.catch(()=>{})
	if (parent?.type === 'ArrayExpression' && grandparent?.type === 'ForOfStatement') {
		const { body } = grandparent;
		const call = body.type === 'ExpressionStatement' ? body.expression : undefined;
		const callee = call?.type === 'CallExpression' ? call.callee : undefined;
		return (
			callee?.type === 'MemberExpression' &&
			callee.property.type === 'Identifier' &&
			callee.property.name === 'catch' &&
			callee.object.type === 'Identifier'
		);
	}
	return false;
}

function collectWords(text: string, words: Set<string>): void {
	for (const match of text.matchAll(WORD)) words.add(match[0]);
}

function commonPrefix(a: string, b: string): number {
	let index = 0;
	while (index < a.length && a[index] === b[index]) index++;
	return index;
}

// FNV-1a 64 over UTF-16 units, spelled as an identifier: first character from START, the rest from PART.
function identifierHash(text: string): string {
	let hash = 0xcbf29ce484222325n;
	for (let index = 0; index < text.length; index++) {
		hash ^= BigInt(text.charCodeAt(index));
		hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
	}
	let name = START[Number(hash % BigInt(START.length))]!;
	hash /= BigInt(START.length);
	while (hash > 0n) {
		name += PART[Number(hash % BigInt(PART.length))]!;
		hash /= BigInt(PART.length);
	}
	return name;
}

// Awaited once every chunk arrives; until then a rejection must not surface as unhandled.
function handled<T>(promise: Promise<T>): Promise<T> {
	promise.catch(() => {});
	return promise;
}
