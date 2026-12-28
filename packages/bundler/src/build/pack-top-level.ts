import { RolldownMagicString, type Plugin } from 'rolldown';
import type { Binding, CallExpression, Node, VariableDeclaration } from '@markless/yuku/yuku';
import { parseChunkCode } from './chunk-ast.ts';
import { runChunkTask } from './chunk-workers.ts';

// Top-level statements of a pack run when it evaluates, even for modules it only declares. Two
// rewrites shrink them: namespace objects are built on first read, and bare `var` lists merge.

type Edit = { readonly start: number; readonly end: number; readonly source: string };

type Namespace = {
	readonly binding: Binding;
	readonly declaration: VariableDeclaration;
	readonly init: CallExpression;
};

const NAMESPACE_HELPER = '__exportAll';

export function lazyNamespaceObjects(fileName: string, code: string): Edit[] {
	if (!code.includes(NAMESPACE_HELPER)) return [];
	const { file, program, errors } = parseChunkCode(fileName, code);
	if (errors.length) return [];
	const helpers = new Set<string>();
	for (const { kind, name, local } of file.imports)
		if (kind === 'named' && name === NAMESPACE_HELPER && local) helpers.add(local.name);
	for (const node of program.body) {
		if (node.type === 'ExportDefaultDeclaration' || node.type === 'ExportAllDeclaration')
			return [];
		if (node.type !== 'VariableDeclaration') continue;
		for (const { id, init } of node.declarations)
			if (
				id.type === 'Identifier' &&
				id.name === NAMESPACE_HELPER &&
				init?.type === 'ArrowFunctionExpression'
			)
				helpers.add(NAMESPACE_HELPER);
	}
	if (!helpers.size) return [];

	const exported = new Set(file.exports.map(({ local }) => local));
	const candidates = new Map<string, Namespace>();
	for (const node of program.body) {
		if (node.type !== 'VariableDeclaration' || node.kind !== 'var') continue;
		if (node.declarations.length !== 1) continue;
		const { id, init } = node.declarations[0]!;
		if (
			id.type !== 'Identifier' ||
			init?.type !== 'CallExpression' ||
			init.callee.type !== 'Identifier' ||
			!helpers.has(init.callee.name)
		)
			continue;
		const binding = file.bindingOf(id);
		if (!binding || exported.has(binding)) continue;
		candidates.set(id.name, { binding, declaration: node, init });
	}
	if (!candidates.size) return [];

	const declared = new Map<string, number>();
	for (const { name, declarations } of file.bindings)
		declared.set(name, (declared.get(name) ?? 0) + declarations.length);
	const names = new Set(declared.keys());
	for (const { name } of file.references) names.add(name);

	const getters = new Map<string, string>();
	for (const [name, { binding }] of candidates) {
		// A name declared a second time anywhere stays eager.
		if (declared.get(name) !== 1) continue;
		if (binding.references.some((reference) => reference.isWrite)) continue;
		let getter = `${name}$namespace`;
		for (let attempt = 1; names.has(getter); attempt++) getter = `${name}$namespace${attempt}`;
		names.add(getter);
		getters.set(name, getter);
	}
	const referenceEdits: Edit[] = [...getters].flatMap(([name, getter]) =>
		candidates.get(name)!.binding.references.map(({ node }) => {
			const parent: Node | null = file.parentOf(node);
			return parent?.type === 'Property' && parent.shorthand
				? { start: parent.start, end: parent.end, source: `${name}:${getter}()` }
				: { start: node.start, end: node.end, source: `${getter}()` };
		}),
	);
	const edits: Edit[] = [];
	const folded = new Set<Edit>();
	for (const [name, getter] of getters) {
		const { declaration, init } = candidates.get(name)!;
		// A namespace that re-exports another reads it inside this init, so its getter call is written here.
		const inner = referenceEdits
			.filter((edit) => edit.start >= init.start && edit.end <= init.end)
			.sort((a, b) => b.start - a.start);
		let value = code.slice(init.start, init.end);
		for (const edit of inner) {
			value =
				value.slice(0, edit.start - init.start) +
				edit.source +
				value.slice(edit.end - init.start);
			folded.add(edit);
		}
		edits.push({
			start: declaration.start,
			end: declaration.end,
			source: `function ${getter}(){return ${getter}.value||(${getter}.value=${value})}`,
		});
	}
	for (const edit of referenceEdits) if (!folded.has(edit)) edits.push(edit);
	return edits;
}

// `var a;var b;` -> `var a,b;` at the first: declarations without initializers hoist either way.
export function mergedBareVarDeclarations(fileName: string, code: string): Edit[] {
	if (!hasTwoBareVarStatements(code)) return [];
	const parsed = parseChunkCode(fileName, code);
	if (parsed.errors.length) return [];
	const bare: { readonly node: VariableDeclaration; readonly names: readonly string[] }[] = [];
	for (const node of parsed.program.body) {
		if (node.type !== 'VariableDeclaration' || node.kind !== 'var') continue;
		const names = node.declarations.flatMap(({ id, init }) =>
			init === null && id.type === 'Identifier' ? [id.name] : [],
		);
		if (names.length === node.declarations.length) bare.push({ node, names });
	}
	if (bare.length < 2) return [];
	const names = bare.flatMap((statement) => statement.names);
	return bare.map(({ node }, index) => ({
		start: node.start,
		end: node.end,
		source: index === 0 ? `var ${names.join(',')};` : '',
	}));
}

// A bare `var` statement's first name is followed by `,` or the statement's end, never `=`, so fewer than two
// such texts means nothing to merge and no parse: parsing every rendered chunk here was 5 s of a 498-page build.
const BARE_VAR_TEXT = /\bvar\s+[^\s,;=(){}[\]]+\s*(?:[,;\n\r}]|$)/g;

function hasTwoBareVarStatements(code: string): boolean {
	BARE_VAR_TEXT.lastIndex = 0;
	return BARE_VAR_TEXT.test(code) && BARE_VAR_TEXT.test(code);
}

// Namespace edits touch initialized declarations and references; merging touches only bare ones.
export function packTopLevelEdits(fileName: string, code: string): Edit[] {
	return [...lazyNamespaceObjects(fileName, code), ...mergedBareVarDeclarations(fileName, code)];
}

export function packTopLevelPlugin(): Plugin {
	return {
		name: 'markless-pack-top-level',
		async renderChunk(code, chunk, options) {
			if (!code.includes(NAMESPACE_HELPER) && !hasTwoBareVarStatements(code)) return null;
			const edits = await runChunkTask('packTopLevelEdits', chunk.fileName, code);
			if (!edits.length) return null;
			const source = new RolldownMagicString(code);
			for (const edit of edits)
				if (edit.source) source.overwrite(edit.start, edit.end, edit.source);
				else source.remove(edit.start, edit.end);
			return {
				code: source.toString(),
				map: options.sourcemap ? source.generateMap({ hires: true }).toString() : null,
			};
		},
	};
}
