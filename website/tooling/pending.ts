import { createRequire } from 'node:module';
import ts from 'typescript';

type Point = { readonly offset: number };
type Node = {
	readonly type: string;
	readonly name?: string | null;
	readonly value?: string;
	readonly position?: { readonly start: Point; readonly end: Point };
	readonly children?: readonly Node[];
};
type Satteri = {
	createMdxHastHandle(source: string): unknown;
	serializeHandle(handle: unknown): unknown;
	dropHandle(handle: unknown): void;
	materializeHastTree(reader: unknown): Node;
	HastReader: new (serialized: unknown) => unknown;
};

// The MDX parser @markless/router compiles pages with, so the offsets cut here are the ones it reads.
const satteri = createRequire(new URL('../../packages/router/package.json', import.meta.url))('satteri') as Satteri;

const PENDING = 'Pending';
const isJsx = (node: Node) => node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement';

function jsxNames(node: Node, into: Set<string>): Set<string> {
	if (isJsx(node) && node.name) into.add(node.name);
	for (const child of node.children ?? []) jsxNames(child, into);
	return into;
}

/** A production page without its `<Pending>` slots: each element goes with its children, and so does any import only they used. */
export function dropPending(source: string): string {
	const handle = satteri.createMdxHastHandle(source);
	let root: Node;
	try {
		root = satteri.materializeHastTree(new satteri.HastReader(satteri.serializeHandle(handle)));
	} finally {
		satteri.dropHandle(handle);
	}
	const removed: Node[] = [];
	const kept = new Set<string>();
	const walk = (node: Node) => {
		if (isJsx(node) && node.name === PENDING) return void removed.push(node);
		if (isJsx(node) && node.name) kept.add(node.name);
		for (const child of node.children ?? []) walk(child);
	};
	walk(root);
	if (removed.length === 0) return source;
	const unused = new Set(removed.flatMap((node) => [...jsxNames(node, new Set())]).filter((name) => !kept.has(name)));
	const cuts: [number, number][] = removed.map((node) => [node.position!.start.offset, node.position!.end.offset]);
	for (const esm of root.children ?? []) {
		if (esm.type !== 'mdxjsEsm' || !esm.position || esm.value === undefined) continue;
		const program = ts.createSourceFile('page.mdx.ts', esm.value, ts.ScriptTarget.Latest);
		for (const statement of program.statements) {
			const local = ts.isImportDeclaration(statement) ? statement.importClause?.name?.text : undefined;
			if (local && unused.has(local))
				cuts.push([esm.position.start.offset + statement.getStart(program), esm.position.start.offset + statement.getEnd()]);
		}
	}
	let next = source;
	for (const [start, end] of cuts.sort((a, b) => b[0] - a[0])) next = next.slice(0, start) + next.slice(end);
	return next;
}
