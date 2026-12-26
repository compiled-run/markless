// Runs beside the editor and reads .tsui files with the compiler of the project they are in, so both read a half-typed file alike.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import type { Markup, MarkupAnswer, MarkupRequest } from './markup.ts';

type Node = { readonly type: string; readonly start: number; readonly end: number; readonly [key: string]: unknown };
type Compiled = {
	readonly cssMappings: ReadonlyArray<{
		readonly sourceOffsets: readonly number[];
		readonly lengths: readonly number[];
	}>;
	readonly sourceAst: Node & { readonly body: readonly Node[] };
};
type Compiler = {
	readonly compileToVolarMappings: (
		source: string,
		filename: string,
		options: { readonly loose: boolean },
	) => Compiled;
};

const compilers = new Map<string, Promise<Compiler>>();

function compilerFor(filename: string): Promise<Compiler> {
	const path = createRequire(pathToFileURL(filename)).resolve('@markless/compiler/editor');
	let compiler = compilers.get(path);
	if (!compiler) compilers.set(path, (compiler = import(pathToFileURL(path).href)));
	return compiler;
}

process.on('disconnect', () => process.exit());
process.on('message', async ({ id, filename, source }: MarkupRequest) => {
	const answer = (fields: Omit<MarkupAnswer, 'id'>) => process.send!({ id, ...fields });
	let compiler: Compiler;
	try {
		compiler = await compilerFor(filename);
	} catch (error) {
		answer({ unavailable: error instanceof Error ? error.message : String(error) });
		return;
	}
	try {
		answer({ markup: markupOf(compiler.compileToVolarMappings(source, filename, { loose: true }), source) });
	} catch {
		// Too broken to read, even repaired.
		answer({});
	}
});

function markupOf({ cssMappings, sourceAst }: Compiled, source: string): Markup {
	const markup: Markup = { sheets: [], classes: [], classTexts: [] };
	const componentAt = (offset: number) =>
		sourceAst.body.findIndex(({ start, end }) => start <= offset && offset < end);
	for (const { sourceOffsets, lengths } of cssMappings)
		markup.sheets.push({
			start: sourceOffsets[0]!,
			end: sourceOffsets[0]! + lengths[0]!,
			component: componentAt(sourceOffsets[0]!),
		});
	const addText = (text: string, start: number) => {
		// A string with an escape in it, or one the repair moved, stands elsewhere than its value says.
		if (source.slice(start, start + text.length) !== text) return;
		const component = componentAt(start);
		markup.classTexts.push({ start, end: start + text.length, component });
		for (const { 0: name, index } of text.matchAll(/\S+/g))
			markup.classes.push({
				name,
				start: start + index,
				end: start + index + name.length,
				component,
			});
	};
	visit(sourceAst, (node) => {
		if (node.type !== 'JSXAttribute' || !isNode(node.name) || node.name.name !== 'class') return;
		if (isNode(node.value)) classTexts(node.value, addText);
	});
	return markup;
}

/** The strings an attribute's value can be, not the ones it compares with. */
function classTexts(node: Node, add: (text: string, start: number) => void): void {
	const into = (...children: unknown[]) => {
		for (const child of children) if (isNode(child)) classTexts(child, add);
	};
	switch (node.type) {
		case 'Literal':
			if (typeof node.value === 'string') add(node.value, node.start + 1);
			break;
		case 'TemplateLiteral':
			for (const quasi of Array.isArray(node.quasis) ? node.quasis : []) {
				const value: unknown = isNode(quasi) && quasi.value;
				if (isNode(quasi) && value && typeof value === 'object' && 'raw' in value)
					add(String(value.raw), quasi.start);
			}
			into(...(Array.isArray(node.expressions) ? node.expressions : []));
			break;
		case 'ConditionalExpression':
			into(node.consequent, node.alternate);
			break;
		case 'LogicalExpression':
			into(node.operator === '&&' ? undefined : node.left, node.right);
			break;
		case 'ArrayExpression':
			into(...(Array.isArray(node.elements) ? node.elements : []));
			break;
		case 'ObjectExpression':
			into(...(Array.isArray(node.properties) ? node.properties : []));
			break;
		case 'Property':
			if (!isNode(node.key)) break;
			if (node.key.type === 'Identifier' && !node.computed) add(String(node.key.name), node.key.start);
			else into(node.key);
			break;
		default:
			into(node.expression);
	}
}

function isNode(value: unknown): value is Node {
	return typeof value === 'object' && value !== null && 'type' in value && 'start' in value;
}

function visit(value: unknown, enter: (node: Node) => void): void {
	if (Array.isArray(value)) for (const child of value) visit(child, enter);
	else if (isNode(value)) {
		enter(value);
		for (const child of Object.values(value)) visit(child, enter);
	}
}
