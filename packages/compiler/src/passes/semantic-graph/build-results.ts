import { b, walk, type CallExpression, type Node, type Program } from '@markless/yuku/yuku';
import type { BuildResultCall, SemanticModuleImport } from '../../artifacts.ts';
import { findAll } from '../../js-ast.ts';

const READER_NAME = '__marklessBuildResult';

/** The calls the build ran ahead of time, by where each starts in `source`. */
export function collectBuildResultCalls(
	program: Program,
	source: string,
	buildResults: Readonly<Record<string, string>>,
): BuildResultCall[] {
	const calls: BuildResultCall[] = [];
	for (const { start, end } of findAll(program, 'CallExpression')) {
		const specifier = buildResults[String(start)];
		if (!specifier) continue;
		calls.push({
			start,
			end,
			source: source.slice(start, end),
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
	{ type, start, end }: Node,
	text: string,
	calls: ReadonlyArray<BuildResultCall> | undefined,
): CallExpression | null {
	if (type !== 'CallExpression' || !text || !calls?.length) return null;
	const call = calls.find((candidate) => candidate.source === text);
	if (!call) return null;
	return b.CallExpression({
		callee: b.Identifier({ name: call.localName, start, end: start }),
		start,
		end,
	});
}

/** Replaces, in place, every call under `root` the build ran with the read of its stored result. */
export function replaceBuildResultCalls(
	root: Node,
	source: string,
	calls: ReadonlyArray<BuildResultCall> | undefined,
): void {
	if (!calls?.length) return;
	walk(root, {
		CallExpression(node, path) {
			if (node === root) return;
			const read = buildResultReadNode(node, source.slice(node.start, node.end), calls);
			if (!read) return;
			path.replace(read);
			path.skip();
		},
	});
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
	node: Node,
	source: string,
	calls: ReadonlyArray<BuildResultCall> | undefined,
): string {
	return sourceWithBuildResults(source, node.start, node.end, calls).trim();
}
