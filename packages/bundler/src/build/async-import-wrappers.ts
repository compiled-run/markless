import {
	type CallExpression,
	type Expression,
	type Node,
	type ObjectExpression,
	type ObjectPattern,
	type Program,
} from '@markless/yuku/yuku';
import { isIdentifierChar, isIdentifierName, unwrap } from '@markless/yuku/yuku/utils';
import { parseChunkCode, textOffsets, walkOffsets } from './chunk-ast.ts';
import { runChunkTask } from './chunk-workers.ts';

type Edit = { readonly start: number; readonly end: number; readonly text: string };

/**
 * Vite rewrites `(await import(x)).a` and `const {a} = await import(x)` into
 * `(async()=>{let{a:e}=await import(x);return{a:e}})()` so it can preload
 * around it. Once the preload call is stripped, that wrapper is only a detour:
 * a reader that takes named keys off the awaited wrapper reads them off
 * `await import(x)` instead, and any other reader gets
 * `import(x).then(m=>({a:m.a}))`, which resolves to the same snapshot object.
 */
export async function unwrapAsyncImportWrappers(bundle: Record<string, unknown>): Promise<void> {
	const chunks = Object.values(bundle).filter(
		(output): output is { type: 'chunk'; code: string; fileName?: string } =>
			isChunk(output) && output.code.includes('async()=>{'),
	);
	const unwrapped = await Promise.all(
		chunks.map((chunk) =>
			runChunkTask('unwrappedAsyncImports', chunk.fileName ?? 'chunk.js', chunk.code),
		),
	);
	for (const [index, chunk] of chunks.entries()) chunk.code = unwrapped[index]!;
}

const GAP = String.raw`(?:\s|/\*[\s\S]*?\*/|//[^\n]*\n)*`;
// The wrapper's opening tokens, comments allowed between them: code without them holds no wrapper.
const WRAPPER_OPENING = new RegExp(
	`async${GAP}\\(${GAP}\\)${GAP}=>${GAP}\\{${GAP}(?:let|const)${GAP}\\{`,
);

export function unwrapAsyncImportWrappersInCode(code: string): string {
	if (!WRAPPER_OPENING.test(code)) return code;
	let program: Program;
	try {
		const parsed = parseChunkCode('chunk.js', code);
		if (parsed.errors.length) return code;
		program = parsed.program;
	} catch {
		return code;
	}
	const edits: Edit[] = [];
	const offsets = textOffsets(code, 'async');
	walkOffsets(program, offsets, {
		CallExpression(node, context) {
			const wrapper = asyncImportWrapper(node);
			if (!wrapper) return;
			context.skip();
			// `await(async` holds no space, and `awaitimport` would be one name.
			const gap = isIdentifierChar(code.charCodeAt(node.start - 1)) ? ' ' : '';
			const source = gap + code.slice(wrapper.awaited.start, wrapper.awaited.end);
			const readerEdits = keyReaderEdits(context.ancestors(), wrapper.keys);
			if (readerEdits) {
				edits.push({ start: node.start, end: node.end, text: source }, ...readerEdits);
				return;
			}
			const entries = [...wrapper.keys].map(
				([key, imported]) => `${propertyKey(key)}:${member(imported)}`,
			);
			edits.push({
				start: node.start,
				end: node.end,
				text: `${source}.then(m=>({${entries.join(',')}}))`,
			});
		},
	});
	let next = code;
	for (const edit of edits.sort((a, b) => b.start - a.start))
		next = next.slice(0, edit.start) + edit.text + next.slice(edit.end);
	return next;
}

type Wrapper = { readonly awaited: Expression; readonly keys: ReadonlyMap<string, string> };

// `(async()=>{let{k:v,..}=await E;return{r:v,..}})()`, and nothing else: returned key -> key read off E.
function asyncImportWrapper(call: CallExpression): Wrapper | undefined {
	if (call.arguments.length > 0 || call.optional) return undefined;
	const callee = unwrap(call.callee);
	if (
		callee.type !== 'ArrowFunctionExpression' ||
		!callee.async ||
		callee.params.length > 0 ||
		callee.body.type !== 'BlockStatement'
	)
		return undefined;
	const [declaration, returned, ...others] = callee.body.body;
	if (
		others.length > 0 ||
		declaration?.type !== 'VariableDeclaration' ||
		declaration.kind === 'var' ||
		declaration.declarations.length !== 1 ||
		returned?.type !== 'ReturnStatement'
	)
		return undefined;
	const { id: pattern, init: awaited } = declaration.declarations[0]!;
	const object = returned.argument;
	if (
		pattern.type !== 'ObjectPattern' ||
		awaited?.type !== 'AwaitExpression' ||
		object?.type !== 'ObjectExpression'
	)
		return undefined;
	const bound = new Map<string, string>();
	for (const property of pattern.properties) {
		const key = plainKey(property);
		if (
			key === undefined ||
			property.type !== 'Property' ||
			property.value.type !== 'Identifier'
		)
			return undefined;
		bound.set(property.value.name, key);
	}
	const keys = new Map<string, string>();
	for (const property of object.properties) {
		const key = plainKey(property);
		if (
			key === undefined ||
			property.type !== 'Property' ||
			property.method ||
			property.value.type !== 'Identifier' ||
			keys.has(key)
		)
			return undefined;
		const imported = bound.get(property.value.name);
		if (imported === undefined) return undefined;
		keys.set(key, imported);
	}
	return { awaited: awaited.argument, keys };
}

// `(await W).r` or `let{r:x}=await W`: the only reads are named keys, taken at once.
function keyReaderEdits(
	parents: readonly Node[],
	keys: ReadonlyMap<string, string>,
): Edit[] | undefined {
	let index = parents.length - 1;
	while (parents[index]?.type === 'ParenthesizedExpression') index--;
	const awaited = parents[index];
	if (awaited?.type !== 'AwaitExpression') return undefined;
	index--;
	while (parents[index]?.type === 'ParenthesizedExpression') index--;
	const reader = parents[index];
	// A method call would see the snapshot object as `this`.
	const call = parents[index - 1];
	const called = call?.type === 'CallExpression' && call.callee === reader;
	if (reader?.type === 'MemberExpression' && !reader.computed && !reader.optional && !called) {
		const { property } = reader;
		const imported = property.type === 'Identifier' ? keys.get(property.name) : undefined;
		return imported !== undefined && isIdentifierName(imported)
			? [{ start: property.start, end: property.end, text: imported }]
			: undefined;
	}
	const pattern = reader?.type === 'VariableDeclarator' ? reader.id : undefined;
	if (pattern?.type !== 'ObjectPattern') return undefined;
	const edits: Edit[] = [];
	for (const property of pattern.properties) {
		const key = plainKey(property);
		const imported = key === undefined ? undefined : keys.get(key);
		if (imported === undefined || property.type !== 'Property') return undefined;
		const node = property.key;
		edits.push(
			property.shorthand
				? { start: node.start, end: node.start, text: `${propertyKey(imported)}:` }
				: { start: node.start, end: node.end, text: propertyKey(imported) },
		);
	}
	return edits;
}

function member(name: string): string {
	return isIdentifierName(name) ? `m.${name}` : `m[${JSON.stringify(name)}]`;
}

function propertyKey(name: string): string {
	return isIdentifierName(name) ? name : JSON.stringify(name);
}

function plainKey(
	property: ObjectPattern['properties'][number] | ObjectExpression['properties'][number],
): string | undefined {
	if (property.type !== 'Property' || property.computed || property.kind !== 'init')
		return undefined;
	const { key } = property;
	if (key.type === 'Identifier') return key.name;
	if (key.type === 'Literal' && typeof key.value === 'string') return key.value;
	return undefined;
}

function isChunk(value: unknown): value is { type: 'chunk'; code: string } {
	return (
		typeof value === 'object' &&
		value !== null &&
		(value as { type?: unknown }).type === 'chunk' &&
		typeof (value as { code?: unknown }).code === 'string'
	);
}
