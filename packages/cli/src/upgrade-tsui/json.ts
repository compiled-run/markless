import {
	createScanner,
	findNodeAtLocation,
	parseTree,
	SyntaxKind,
	type Node,
	type ParseError,
} from 'jsonc-parser';
import type { Edit } from './endings.ts';

export const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** A JSON file with comments as its tree; null when it does not parse. */
export function jsonTree(source: string): Node | null {
	const errors: ParseError[] = [];
	const tree = parseTree(source, errors, { allowTrailingComma: true });
	return tree && errors.length === 0 ? tree : null;
}

export function readJson(source: string): unknown {
	const tree = jsonTree(source);
	return tree ? valueOf(tree) : undefined;
}

function valueOf(node: Node): unknown {
	if (node.type === 'array') return (node.children ?? []).map(valueOf);
	if (node.type !== 'object') return node.value;
	return Object.fromEntries(propertiesOf(node).map(({ key, value }) => [key, valueOf(value)]));
}

export type Property = {
	readonly key: string;
	readonly keyNode: Node;
	readonly value: Node;
	readonly node: Node;
};

export function propertiesOf(node: Node | undefined): Property[] {
	if (node?.type !== 'object') return [];
	return (node.children ?? []).flatMap((child) => {
		const [keyNode, value] = child.children ?? [];
		return keyNode && value
			? [{ key: String(keyNode.value), keyNode, value, node: child }]
			: [];
	});
}

export const nodeAt = (tree: Node, ...path: Array<string | number>) =>
	findNodeAtLocation(tree, path);

export function stringsIn(node: Node | undefined): Node[] {
	if (!node) return [];
	if (node.type === 'string') return [node];
	if (node.type === 'property') return stringsIn(node.children?.[1]);
	return (node.children ?? []).flatMap(stringsIn);
}

export const replaceString = (node: Node, text: string): Edit => ({
	start: node.offset,
	end: node.offset + node.length,
	text: JSON.stringify(text),
});

/** Takes a property or an array element out with its comma, and with its line when it stands alone on it. */
export function removeEntry(source: string, node: Node): Edit[] {
	const [start, end] = [node.offset, node.offset + node.length];
	const commas = commaPositions(source);
	const after = commas.find((comma) => comma >= end && onlyTrivia(source, end, comma));
	const before = commas.findLast(
		(comma) => comma < start && onlyTrivia(source, comma + 1, start),
	);
	const entryEnd = after === undefined ? end : after + 1;
	const lineStart = source.lastIndexOf('\n', start - 1) + 1;
	const newline = source.indexOf('\n', entryEnd);
	const ownLines =
		newline !== -1 &&
		source.slice(lineStart, start).trim() === '' &&
		source.slice(entryEnd, newline).trim() === '';
	const edits: Edit[] = [];
	if (after === undefined && before !== undefined)
		edits.push({ start: before, end: before + 1, text: '' });
	if (ownLines) edits.push({ start: lineStart, end: newline + 1, text: '' });
	else {
		const space = after === undefined ? 0 : /^[ \t]*/.exec(source.slice(entryEnd))![0].length;
		const from =
			after === undefined && before !== undefined ? skipSpaceBack(source, start) : start;
		edits.push({ start: Math.max(from, (before ?? -1) + 1), end: entryEnd + space, text: '' });
	}
	return edits;
}

function skipSpaceBack(source: string, position: number): number {
	let start = position;
	while (source[start - 1] === ' ' || source[start - 1] === '\t') start -= 1;
	return start;
}

function commaPositions(source: string): number[] {
	const scanner = createScanner(source, true);
	const commas: number[] = [];
	for (let kind = scanner.scan(); kind !== SyntaxKind.EOF; kind = scanner.scan())
		if (kind === SyntaxKind.CommaToken) commas.push(scanner.getTokenOffset());
	return commas;
}

const onlyTrivia = (source: string, start: number, end: number) =>
	createScanner(source.slice(start, end), true).scan() === SyntaxKind.EOF;
