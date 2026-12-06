import { findAll, analyzeModule } from './js-ast.ts';
import type { AnyNode } from './ast/nodes.ts';

/** Internal: one coloured range of a source file, for the development error overlay. */
export type SourceHighlight = {
	readonly start: number;
	readonly end: number;
	readonly kind: 'keyword' | 'control' | 'tag' | 'attribute' | 'string' | 'number' | 'comment';
};

const CONTROL: Readonly<Record<string, string>> = {
	JSXForExpression: '@for',
	JSXIfExpression: '@if',
	JSXSwitchExpression: '@switch',
	JSXTryExpression: '@try',
};

/** Internal: colours read from the parsed tree; a file that does not parse gets none. */
export function sourceHighlights(source: string, filename: string): ReadonlyArray<SourceHighlight> {
	let module: ReturnType<typeof analyzeModule>;
	try {
		module = analyzeModule(source, { path: filename });
	} catch {
		return [];
	}
	const program = module.program as unknown as AnyNode;
	const ranges: SourceHighlight[] = [];
	const at = (start: number, length: number, kind: SourceHighlight['kind']) =>
		ranges.push({ start, end: start + length, kind });
	for (const comment of module.comments)
		ranges.push({ start: comment.start, end: comment.end, kind: 'comment' });
	for (const node of findAll(
		program as never,
		[
			'Literal',
			'TemplateLiteral',
			'JSXOpeningElement',
			'JSXClosingElement',
			'JSXAttribute',
			'VariableDeclaration',
			'FunctionDeclaration',
			'ImportDeclaration',
			'ExportNamedDeclaration',
			'ExportDefaultDeclaration',
			'ReturnStatement',
			...Object.keys(CONTROL),
		] as never,
	) as unknown as AnyNode[]) {
		const start = node.start as number;
		const end = node.end as number;
		switch (node.type) {
			case 'Literal':
				if (typeof node.value === 'string') ranges.push({ start, end, kind: 'string' });
				else if (typeof node.value === 'number')
					ranges.push({ start, end, kind: 'number' });
				break;
			case 'TemplateLiteral':
				ranges.push({ start, end, kind: 'string' });
				break;
			case 'JSXOpeningElement':
			case 'JSXClosingElement': {
				const name = node.name as AnyNode | undefined;
				if (name)
					ranges.push({
						start: name.start as number,
						end: name.end as number,
						kind: 'tag',
					});
				break;
			}
			case 'JSXAttribute': {
				const name = node.name as AnyNode | undefined;
				if (name)
					ranges.push({
						start: name.start as number,
						end: name.end as number,
						kind: 'attribute',
					});
				break;
			}
			case 'VariableDeclaration':
				at(start, String(node.kind).length, 'keyword');
				break;
			case 'FunctionDeclaration':
				at(node.async ? start + 'async '.length : start, 'function'.length, 'keyword');
				break;
			case 'ImportDeclaration':
				at(start, 'import'.length, 'keyword');
				break;
			case 'ExportNamedDeclaration':
				at(start, 'export'.length, 'keyword');
				break;
			case 'ExportDefaultDeclaration':
				at(start, 'export default'.length, 'keyword');
				break;
			case 'ReturnStatement':
				at(start, 'return'.length, 'keyword');
				break;
			default: {
				const keyword = CONTROL[String(node.type)];
				if (keyword) at(start, keyword.length, 'control');
			}
		}
	}
	return ranges.sort((left, right) => left.start - right.start);
}
