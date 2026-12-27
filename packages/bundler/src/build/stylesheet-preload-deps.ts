import { dirname, join } from 'pathe';
import {
	walk,
	type ArrayExpression,
	type CallExpression,
	type Node,
	type Program,
	type VariableDeclaration,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { parseChunkCode } from './chunk-ast.ts';

type Edit = { readonly start: number; readonly end: number; readonly text: string };

// Vite's name for the table of files a chunk's dynamic imports wait for.
const DEPENDENCY_TABLE = '__vite__mapDeps';

/** The chunk with every stylesheet left out of the files its dynamic imports wait for. */
export function stylesheetlessPreloads(
	fileName: string,
	code: string,
	stylesheets: readonly string[],
): string {
	if (!code.includes(DEPENDENCY_TABLE)) return code;
	const { file, program, errors } = parseChunkCode(fileName, code);
	if (errors.length) return code;
	const table = dependencyTable(program);
	if (!table) return code;
	const named = new Set(stylesheets);
	// A relative base writes each file relative to the chunk that waits for it.
	const output = (file: string) => (file.startsWith('.') ? join(dirname(fileName), file) : file);
	const dropped = new Set(
		table.files.flatMap((file, index) => (named.has(output(file)) ? [index] : [])),
	);
	if (dropped.size === 0) return code;
	const edits: Edit[] = [];
	const emptied: Node[] = [table.statement];
	for (const call of tableCalls(program)) {
		const kept = call.indexes.filter((index) => !dropped.has(index));
		if (kept.length === call.indexes.length) continue;
		if (kept.length === 0) emptied.push(call.node);
		edits.push(
			kept.length === 0
				? { start: call.node.start, end: call.node.end, text: '[]' }
				: { start: call.list.start, end: call.list.end, text: `[${kept.join(',')}]` },
		);
	}
	const unread = file.references.every(
		({ name, node }) =>
			name !== DEPENDENCY_TABLE ||
			emptied.some((gone) => gone.start <= node.start && node.end <= gone.end),
	);
	if (unread && table.statement.declarations.length === 1)
		edits.push({ start: table.statement.start, end: table.statement.end, text: '' });
	return applyEdits(code, edits);
}

function dependencyTable(
	program: Program,
): { readonly files: readonly string[]; readonly statement: VariableDeclaration } | undefined {
	for (const statement of program.body) {
		if (statement.type !== 'VariableDeclaration') continue;
		for (const { id, init } of statement.declarations) {
			if (id.type !== 'Identifier' || id.name !== DEPENDENCY_TABLE) continue;
			const files = init ? firstStringList(init) : undefined;
			return files && { files, statement };
		}
	}
	return undefined;
}

function firstStringList(node: Node): readonly string[] | undefined {
	let found: readonly string[] | undefined;
	walk(node, {
		ArrayExpression({ elements }, context) {
			if (!elements.every(is.StringLiteral)) return;
			found = elements.map((element) => element.value);
			context.stop();
		},
	});
	return found;
}

type TableCall = {
	readonly node: CallExpression;
	readonly list: ArrayExpression;
	readonly indexes: readonly number[];
};

function tableCalls(program: Program): TableCall[] {
	const calls: TableCall[] = [];
	walk(program, {
		CallExpression(node) {
			if (node.callee.type !== 'Identifier' || node.callee.name !== DEPENDENCY_TABLE) return;
			const [list] = node.arguments;
			if (list?.type !== 'ArrayExpression' || !list.elements.every(is.NumericLiteral)) return;
			calls.push({ node, list, indexes: list.elements.map((element) => element.value) });
		},
	});
	return calls;
}

function applyEdits(code: string, edits: readonly Edit[]): string {
	let next = code;
	for (const edit of [...edits].sort((left, right) => right.start - left.start))
		next = next.slice(0, edit.start) + edit.text + next.slice(edit.end);
	return next;
}
