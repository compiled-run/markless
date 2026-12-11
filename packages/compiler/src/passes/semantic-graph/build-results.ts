import type { BuildResultCall, SemanticModuleImport } from '../../artifacts.ts';
import type { AnyNode } from '../../ast/nodes.ts';
import { findAll } from '../../js-ast.ts';
import type { EmissionNode } from '../emit-codegen.ts';

const READER_NAME = '__marklessBuildResult';
const NOT_CODE = new Set([
	'parent',
	'loc',
	'range',
	'comments',
	'leadingComments',
	'trailingComments',
	'metadata',
]);

/** The calls the build ran ahead of time, by where each starts in `source`. */
export function collectBuildResultCalls(
	ast: AnyNode,
	source: string,
	buildResults: Readonly<Record<string, string>>,
): BuildResultCall[] {
	const calls: BuildResultCall[] = [];
	for (const node of findAll(ast as never, 'CallExpression') as unknown as AnyNode[]) {
		const specifier = buildResults[String(node.start)];
		if (!specifier) continue;
		calls.push({
			start: node.start as number,
			end: node.end as number,
			source: source.slice(node.start as number, node.end as number),
			localName: `${READER_NAME}${calls.length}`,
			specifier,
		});
	}
	return calls;
}

export function buildResultImports(calls: ReadonlyArray<BuildResultCall>): SemanticModuleImport[] {
	return calls.map((call) => ({
		localName: call.localName,
		source: call.specifier,
		kind: 'default',
	}));
}

/**
 * The read of a stored result that stands in for `node`, when `node` is one of the calls the build ran. Emitters
 * recognise authored nodes by their text; a call the build ran has build-known arguments, so the same text with the
 * same callee is the same result wherever it appears.
 */
export function buildResultReadNode(
	node: AnyNode,
	text: string | null,
	calls: ReadonlyArray<BuildResultCall> | undefined,
): EmissionNode | null {
	if (node.type !== 'CallExpression' || !text || !calls?.length) return null;
	const call = calls.find((candidate) => candidate.source === text);
	if (!call) return null;
	return {
		type: 'CallExpression',
		callee: { type: 'Identifier', name: call.localName, start: node.start, end: node.start },
		arguments: [],
		optional: false,
		start: node.start,
		end: node.end,
	};
}

/** Replaces, in place, every call under `root` the build ran with the read of its stored result. */
export function replaceBuildResultCalls(
	root: AnyNode,
	source: string,
	calls: ReadonlyArray<BuildResultCall> | undefined,
): void {
	if (!calls?.length) return;
	const visit = (node: AnyNode) => {
		for (const [key, value] of Object.entries(node)) {
			if (NOT_CODE.has(key)) continue;
			if (Array.isArray(value)) {
				value.forEach((item, index) => {
					if (isNode(item)) value[index] = replaced(item);
				});
				continue;
			}
			if (isNode(value)) (node as Record<string, unknown>)[key] = replaced(value);
		}
	};
	const replaced = (node: AnyNode): AnyNode => {
		const text =
			typeof node.start === 'number' ? source.slice(node.start, node.end as number) : null;
		const read = buildResultReadNode(node, text, calls);
		if (read) return read as unknown as AnyNode;
		visit(node);
		return node;
	};
	visit(root);
}

/** The authored text from `start` to `end` of `source`, each call the build ran inside it spelled as its read. */
export function sourceWithBuildResults(
	source: string,
	start: number,
	end: number,
	calls: ReadonlyArray<BuildResultCall> | undefined,
): string {
	const inside = (calls ?? []).filter((call) => call.start >= start && call.end <= end);
	let text = '';
	let at = start;
	for (const call of inside.toSorted((a, b) => a.start - b.start)) {
		text += `${source.slice(at, call.start)}${call.localName}()`;
		at = call.end;
	}
	return text + source.slice(at, end);
}

/** `expressionSource`, with each call the build ran inside the node spelled as its read. */
export function nodeSourceWithBuildResults(
	node: AnyNode,
	source: string,
	calls: ReadonlyArray<BuildResultCall> | undefined,
): string {
	if (typeof node.start !== 'number' || typeof node.end !== 'number') return '';
	return sourceWithBuildResults(source, node.start, node.end, calls).trim();
}

function isNode(value: unknown): value is AnyNode {
	return (
		!!value &&
		typeof value === 'object' &&
		typeof (value as { type?: unknown }).type === 'string'
	);
}
