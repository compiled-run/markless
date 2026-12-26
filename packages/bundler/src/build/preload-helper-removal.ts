import { basename, dirname, join } from 'pathe';
import {
	walk,
	type AssignmentExpression,
	type Node,
	type Program,
	type SequenceExpression,
	type SourceFile,
	type Span,
	type VariableDeclarator,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { moduleExportName, parseChunkCode, type ParsedChunk } from './chunk-ast.ts';
import { runChunkTask } from './chunk-workers.ts';

export type PreloadHelperChunk = {
	readonly fileName: string;
	code: string;
	imports?: string[];
};

type Edit = { readonly start: number; readonly end: number; readonly text: string };
type Reference = { readonly node: Node; readonly parents: readonly Node[] };
type HelperExport = 'init' | 'preload';
type ChunkRewrite = { readonly code: string; readonly droppedImport: boolean };

// Empty preload wrappers are stripped per chunk; this drops the then-unused helper, its inits and imports bundle-wide, or changes nothing.
export async function stripUnusedVitePreloadHelperFromBundle(
	chunks: readonly PreloadHelperChunk[],
): Promise<void> {
	for (const helperChunk of chunks) {
		if (!helperChunk.code.includes('vite:preloadError')) continue;
		const rewrites = await planHelperRemoval(helperChunk, chunks);
		if (!rewrites) continue;
		for (const [chunk, rewrite] of rewrites) {
			chunk.code = rewrite.code;
			if (rewrite.droppedImport && Array.isArray(chunk.imports)) {
				chunk.imports = chunk.imports.filter(
					(fileName) => fileName !== helperChunk.fileName,
				);
			}
		}
	}
}

async function planHelperRemoval(
	helperChunk: PreloadHelperChunk,
	chunks: readonly PreloadHelperChunk[],
): Promise<Map<PreloadHelperChunk, ChunkRewrite> | undefined> {
	const code = helperChunk.code;
	const parsed = parse(code);
	if (!parsed) return undefined;
	const { file, program } = parsed;
	const helper = findHelperModule(program, code, code.indexOf('vite:preloadError'));
	if (!helper) return undefined;

	const edits: Edit[] = [...helper.removals];
	const exported = new Map<string, HelperExport>();
	const removedLocals = new Set([helper.initName, ...helper.helperVars]);
	for (const { node, local } of file.exports)
		if (node.type !== 'ExportSpecifier' && local && removedLocals.has(local.name))
			return undefined;
	for (const statement of program.body) {
		if (statement.type !== 'ExportNamedDeclaration') continue;
		if (statement.source) return undefined;
		const { specifiers } = statement;
		const removed = new Set<Node>();
		for (const specifier of specifiers) {
			const local = moduleExportName(specifier.local);
			if (!removedLocals.has(local)) continue;
			if (local !== helper.initName && local !== helper.preloadName) return undefined;
			exported.set(
				moduleExportName(specifier.exported),
				local === helper.initName ? 'init' : 'preload',
			);
			removed.add(specifier);
		}
		edits.push(...listRemoval(code, statement, specifiers, removed));
	}

	const initCalls: Reference[] = [];
	for (const [name, found] of moduleReferences(file, removedLocals)) {
		for (const reference of found) {
			if (insideAny(reference.node, helper.removals)) continue;
			if (reference.parents.at(-1)?.type === 'ExportSpecifier') continue;
			if (name !== helper.initName) return undefined;
			initCalls.push(reference);
		}
	}
	const callEdits = initCallRemovals(initCalls);
	if (!callEdits) return undefined;
	const helperCode = applyEdits(code, [...edits, ...callEdits]);
	if (helperCode === undefined) return undefined;

	const rewrites = new Map<PreloadHelperChunk, ChunkRewrite>();
	rewrites.set(helperChunk, { code: helperCode, droppedImport: false });
	if (exported.size === 0) return rewrites;

	const helperBase = basename(helperChunk.fileName);
	const importers = chunks.filter(
		(chunk) => chunk !== helperChunk && chunk.code.includes(helperBase),
	);
	const context = { helperFileName: helperChunk.fileName, exported };
	// In bundle order, a window ahead: one importer that keeps the helper ends the plan, so the rest never run.
	const pending: Promise<ChunkRewrite | undefined | false>[] = [];
	const launch = (index: number) => {
		const chunk = importers[index]!;
		const rewrite = runChunkTask('helperImporterRewrite', chunk.fileName, chunk.code, context);
		rewrite.catch(() => {});
		pending[index] = rewrite;
	};
	let next = 0;
	for (; next < Math.min(IMPORTER_WINDOW, importers.length); next++) launch(next);
	for (const [index, chunk] of importers.entries()) {
		const rewrite = await pending[index]!;
		if (rewrite === false) return undefined;
		if (next < importers.length) launch(next++);
		if (rewrite) rewrites.set(chunk, rewrite);
	}
	return rewrites;
}

const IMPORTER_WINDOW = 16;

export function helperImporterRewrite(
	fileName: string,
	code: string,
	context: {
		readonly helperFileName: string;
		readonly exported: ReadonlyMap<string, HelperExport>;
	},
): ChunkRewrite | undefined | false {
	return rewriteImporter({ fileName, code }, context.helperFileName, context.exported);
}

type HelperModule = {
	readonly initName: string;
	readonly preloadName: string;
	readonly helperVars: readonly string[];
	readonly removals: readonly Edit[];
};

// `var a,p;function i(){return(i=esm((()=>{a=..,p=function(){..}})))()}` or the older `var a,p,i=esm(..)`.
function findHelperModule(
	program: Program,
	code: string,
	marker: number,
): HelperModule | undefined {
	let found: { readonly assignment: AssignmentExpression; readonly parents: Node[] } | undefined;
	walk(program, {
		AssignmentExpression(node, context) {
			const { left, right } = node;
			if (right.type !== 'FunctionExpression' || marker < right.start || marker > right.end)
				return;
			if (left.type !== 'Identifier') return;
			found = { assignment: node, parents: context.ancestors() };
			context.stop();
		},
	});
	if (!found) return undefined;

	const { assignment: marked, parents } = found;
	let cursor = parents.pop();
	const assignments = cursor?.type === 'SequenceExpression' ? cursor.expressions : [marked];
	if (cursor?.type === 'SequenceExpression') cursor = parents.pop();
	if (cursor?.type !== 'ExpressionStatement') return undefined;
	const block = parents.pop();
	if (block?.type !== 'BlockStatement' || block.body.length !== 1) return undefined;
	const arrow = parents.pop();
	if (arrow?.type !== 'ArrowFunctionExpression' || arrow.params.length > 0) return undefined;
	const call = skipParens(parents);
	if (call?.type !== 'CallExpression' || call.arguments.length !== 1) return undefined;

	const helperVars: string[] = [];
	for (const assignment of assignments) {
		const name =
			assignment.type === 'AssignmentExpression' && assignment.operator === '='
				? identifierName(assignment.left)
				: undefined;
		if (!name) return undefined;
		helperVars.push(name);
	}
	const preloadName = identifierName(marked.left)!;

	const owner = skipParens(parents);
	let initName: string | undefined;
	let initDeclarator: VariableDeclarator | undefined;
	const removals: Edit[] = [];
	if (owner?.type === 'AssignmentExpression') {
		initName = identifierName(owner.left);
		const invoke = skipParens(parents);
		const returned = parents.pop();
		const body = parents.pop();
		const declaration = parents.pop();
		if (
			invoke?.type !== 'CallExpression' ||
			invoke.arguments.length > 0 ||
			returned?.type !== 'ReturnStatement' ||
			body?.type !== 'BlockStatement' ||
			body.body.length !== 1 ||
			declaration?.type !== 'FunctionDeclaration' ||
			declaration.params.length > 0 ||
			identifierName(declaration.id) !== initName ||
			parents.at(-1)?.type !== 'Program'
		)
			return undefined;
		removals.push({ start: declaration.start, end: declaration.end, text: '' });
	} else if (owner?.type === 'VariableDeclarator') {
		initName = identifierName(owner.id);
		initDeclarator = owner;
		if (parents.pop()?.type !== 'VariableDeclaration' || parents.at(-1)?.type !== 'Program')
			return undefined;
	}
	if (!initName) return undefined;

	const declared = new Set<string>();
	for (const statement of program.body) {
		if (statement.type !== 'VariableDeclaration') continue;
		const declarators = statement.declarations;
		const removed = new Set<Node>();
		for (const declarator of declarators) {
			const name = identifierName(declarator.id);
			if (declarator === initDeclarator) removed.add(declarator);
			else if (name !== undefined && helperVars.includes(name) && !declarator.init) {
				removed.add(declarator);
				declared.add(name);
			}
		}
		removals.push(...listRemoval(code, statement, declarators, removed));
	}
	if (helperVars.some((name) => !declared.has(name))) return undefined;
	return { initName, preloadName, helperVars, removals };
}

// false: an import of the helper this pass cannot rewrite, so nothing is removed anywhere.
function rewriteImporter(
	chunk: PreloadHelperChunk,
	helperFileName: string,
	exported: ReadonlyMap<string, HelperExport>,
): ChunkRewrite | undefined | false {
	const parsed = parse(chunk.code);
	if (!parsed) return false;
	const { file, program } = parsed;
	const helperBase = basename(helperFileName);
	const resolvesToHelper = (source: Node | null | undefined): boolean | undefined => {
		if (!is.StringLiteral(source) || basename(source.value) !== helperBase) return false;
		const specifier = source.value;
		if (!specifier.startsWith('.')) return undefined;
		return join(dirname(chunk.fileName), specifier) === helperFileName;
	};

	const edits: Edit[] = [];
	const locals = new Map<string, HelperExport>();
	let droppedImport = false;
	for (const statement of program.body) {
		if (
			statement.type === 'ExportAllDeclaration' ||
			statement.type === 'ExportNamedDeclaration'
		) {
			if (resolvesToHelper(statement.source) !== false) return false;
			continue;
		}
		if (statement.type !== 'ImportDeclaration') continue;
		const target = resolvesToHelper(statement.source);
		if (target === undefined) return false;
		if (!target) continue;
		const { specifiers } = statement;
		const removed = new Set<Node>();
		for (const specifier of specifiers) {
			if (specifier.type !== 'ImportSpecifier') return false;
			const role = exported.get(moduleExportName(specifier.imported));
			if (!role) continue;
			locals.set(specifier.local.name, role);
			removed.add(specifier);
		}
		if (removed.size > 0 && removed.size === specifiers.length) droppedImport = true;
		edits.push(...listRemoval(chunk.code, statement, specifiers, removed));
	}

	let unsafeDynamicImport = false;
	walk(program, {
		ImportExpression({ source }, context) {
			const target = resolvesToHelper(source);
			if (target === false) return;
			unsafeDynamicImport =
				target === undefined || readsRemovedExport(file, context.ancestors(), exported);
			if (unsafeDynamicImport) context.stop();
		},
	});
	if (unsafeDynamicImport) return false;
	if (locals.size === 0) return undefined;

	const initCalls: Reference[] = [];
	for (const [name, found] of moduleReferences(file, new Set(locals.keys()))) {
		if (found.length > 0 && locals.get(name) !== 'init') return false;
		initCalls.push(...found);
	}
	const callEdits = initCallRemovals(initCalls);
	if (!callEdits) return false;
	const next = applyEdits(chunk.code, [...edits, ...callEdits]);
	return next === undefined ? false : { code: next, droppedImport };
}

// `import(helper).then((ns) => ns.x)` may read only exports this pass keeps.
function readsRemovedExport(
	file: SourceFile,
	parents: readonly Node[],
	exported: ReadonlyMap<string, HelperExport>,
): boolean {
	const member = parents.at(-1);
	const call = parents.at(-2);
	if (
		member?.type !== 'MemberExpression' ||
		member.computed ||
		identifierName(member.property) !== 'then' ||
		call?.type !== 'CallExpression' ||
		call.callee !== member
	)
		return true;
	const [callback] = call.arguments;
	if (callback?.type !== 'ArrowFunctionExpression' || callback.params.length !== 1) return true;
	const [param] = callback.params;
	if (param?.type !== 'Identifier') return true;
	for (const { node } of file.bindingOf(param)?.references ?? []) {
		const parent = file.parentOf(node);
		const property =
			parent?.type === 'MemberExpression' && !parent.computed && parent.object === node
				? identifierName(parent.property)
				: undefined;
		if (property === undefined || exported.has(property)) return true;
	}
	return false;
}

function initCallRemovals(references: readonly Reference[]): Edit[] | undefined {
	const bySequence = new Map<
		SequenceExpression,
		{ readonly statement: Node[]; readonly calls: Set<Node> }
	>();
	const edits: Edit[] = [];
	for (const reference of references) {
		const parents = [...reference.parents];
		const call = parents.pop();
		if (
			call?.type !== 'CallExpression' ||
			call.callee !== reference.node ||
			call.optional ||
			call.arguments.length > 0
		)
			return undefined;
		const parent = parents.pop();
		if (parent?.type === 'SequenceExpression') {
			const entry = bySequence.get(parent) ?? { statement: [...parents], calls: new Set() };
			entry.calls.add(call);
			bySequence.set(parent, entry);
			continue;
		}
		if (parent?.type !== 'ExpressionStatement') return undefined;
		const removal = statementRemoval(parent, parents.at(-1));
		if (!removal) return undefined;
		edits.push(removal);
	}
	for (const [sequence, { statement, calls }] of bySequence) {
		const { expressions } = sequence;
		if (calls.size < expressions.length) {
			edits.push(...commaListRemovals(expressions, calls));
			continue;
		}
		const holder = statement.at(-1);
		if (holder?.type !== 'ExpressionStatement') return undefined;
		const removal = statementRemoval(holder, statement.at(-2));
		if (!removal) return undefined;
		edits.push(removal);
	}
	return edits;
}

function statementRemoval(statement: Node, container: Node | undefined): Edit | undefined {
	if (container?.type !== 'BlockStatement' && container?.type !== 'Program') return undefined;
	return { start: statement.start, end: statement.end, text: '' };
}

function listRemoval(
	code: string,
	statement: Node,
	items: readonly Node[],
	removed: ReadonlySet<Node>,
): Edit[] {
	if (removed.size === 0) return [];
	if (removed.size < items.length) return commaListRemovals(items, removed);
	const end = code[statement.end] === ';' ? statement.end + 1 : statement.end;
	return [{ start: statement.start, end, text: '' }];
}

function commaListRemovals(items: readonly Node[], removed: ReadonlySet<Node>): Edit[] {
	const edits: Edit[] = [];
	for (let index = 0; index < items.length; index++) {
		if (!removed.has(items[index]!)) continue;
		let last = index;
		while (last + 1 < items.length && removed.has(items[last + 1]!)) last++;
		edits.push(
			last + 1 < items.length
				? { start: items[index]!.start, end: items[last + 1]!.start, text: '' }
				: { start: items[index - 1]!.end, end: items[last]!.end, text: '' },
		);
		index = last;
	}
	return edits;
}

function applyEdits(code: string, edits: readonly Edit[]): string | undefined {
	const ordered = [...edits].sort((left, right) => right.start - left.start);
	let next = code;
	let floor = Number.POSITIVE_INFINITY;
	for (const edit of ordered) {
		if (edit.end > floor) return undefined;
		next = next.slice(0, edit.start) + edit.text + next.slice(edit.end);
		floor = edit.start;
	}
	return parse(next) ? next : undefined;
}

function insideAny(node: Span, ranges: readonly Edit[]): boolean {
	return ranges.some((range) => node.start >= range.start && node.end <= range.end);
}

function skipParens(parents: Node[]): Node | undefined {
	let node = parents.pop();
	while (node?.type === 'ParenthesizedExpression') node = parents.pop();
	return node;
}

// Reads of each name that no scope inside the module declares again.
function moduleReferences(file: SourceFile, names: ReadonlySet<string>): Map<string, Reference[]> {
	const found = new Map<string, Reference[]>();
	for (const { name, node, binding } of file.references) {
		if (!names.has(name) || (binding && binding.scope !== file.rootScope)) continue;
		const parents = [...file.ancestors(node)].slice(1).reverse();
		found.set(name, [...(found.get(name) ?? []), { node, parents }]);
	}
	return found;
}

function parse(code: string): ParsedChunk | undefined {
	try {
		const parsed = parseChunkCode('chunk.js', code);
		return parsed.errors.length ? undefined : parsed;
	} catch {
		return undefined;
	}
}

function identifierName(node: Node | null | undefined): string | undefined {
	return node?.type === 'Identifier' ? node.name : undefined;
}
