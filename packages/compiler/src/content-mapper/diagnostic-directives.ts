import { walk, type Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import type { MarklessCompileError, Program } from '../js-ast.ts';
import type { MarklessCodeMapping } from '../type-service.ts';
import { type DiagnosticDirective, IGNORE_ERRORS } from './protocol.ts';

type Range = {
	originalStart: number;
	originalEnd: number;
	generatedStart: number;
	generatedEnd: number;
};

/**
 * TypeScript finds some of the compiler's errors again in the generated code. Each directive hides
 * its copy, over the statement, member or element that holds the compiler's error. Another hides that
 * the wrong name a repair closes an open tag with does not exist. Neither hides a syntax error.
 */
export function ignoreDirectives(
	errors: readonly MarklessCompileError[],
	program: Program,
	mappings: readonly MarklessCodeMapping[],
): DiagnosticDirective[] {
	const ranges = errors
		.flatMap((error) => {
			if (error.pos === undefined) return [];
			const holder = holderAt(program, error.pos);
			const start = holder?.start ?? error.pos;
			const end = holder?.end ?? Math.max(error.end ?? 0, error.pos + 1);
			return generatedRanges(mappings, start, end);
		})
		.concat(
			mappings.filter((mapping) => mapping.data.customData.wrongName).map(closingTagRange),
		)
		.sort((left, right) => left.generatedStart - right.generatedStart);
	const merged: Range[] = [];
	for (const range of ranges) {
		const last = merged.at(-1);
		if (last && range.generatedStart < last.generatedEnd) {
			last.originalStart = Math.min(last.originalStart, range.originalStart);
			last.originalEnd = Math.max(last.originalEnd, range.originalEnd);
			last.generatedEnd = Math.max(last.generatedEnd, range.generatedEnd);
		} else merged.push(range);
	}
	return merged.map((range) => [
		range.originalStart,
		range.originalEnd - range.originalStart,
		range.generatedStart,
		range.generatedEnd,
		IGNORE_ERRORS,
	]);
}

/** The closing tag around a wrong name, from its `</`, where TypeScript puts the error. */
function closingTagRange(name: MarklessCodeMapping): Range {
	const originalStart = name.sourceOffsets[0]!;
	const generatedStart = name.generatedOffsets[0]!;
	return {
		originalStart,
		originalEnd: originalStart + name.lengths[0]!,
		generatedStart: generatedStart - '</'.length,
		generatedEnd: generatedStart + name.generatedLengths[0]!,
	};
}

const isHolder = (node: Node): boolean =>
	is.Statement(node) ||
	is.ModuleDeclaration(node) ||
	is.Method(node) ||
	is.oneOf(node, [
		'PropertyDefinition',
		'TSAbstractPropertyDefinition',
		'AccessorProperty',
		'StaticBlock',
		'TSPropertySignature',
		'TSMethodSignature',
		'JSXElement',
		'JSXFragment',
		'JSXStyleElement',
	]);

/** The innermost statement, member or element around an offset. */
function holderAt(program: Program, offset: number): Node | undefined {
	let holder: Node | undefined;
	walk(program, {
		enter(node, context) {
			if (node.start > offset || offset >= node.end) context.skip();
			else if (isHolder(node)) holder = node;
		},
	});
	return holder;
}

/** The generated code of an authored range, which is in several places when the compiler moved part of it. */
function generatedRanges(
	mappings: readonly MarklessCodeMapping[],
	originalStart: number,
	originalEnd: number,
): Range[] {
	const segments = mappings
		.flatMap((mapping) =>
			mapping.sourceOffsets.map((source, index) => {
				const start = mapping.generatedOffsets[index]!;
				const length = mapping.generatedLengths[index]!;
				const sourceEnd = source + mapping.lengths[index]!;
				if (
					source <= originalStart &&
					originalEnd <= sourceEnd &&
					length === sourceEnd - source
				)
					return {
						start: start + originalStart - source,
						end: start + originalEnd - source,
						inside: true,
					};
				return {
					start,
					end: start + length,
					inside: source >= originalStart && sourceEnd <= originalEnd,
				};
			}),
		)
		.sort((left, right) => left.start - right.start || left.end - right.end);
	const ranges: Range[] = [];
	let current: Range | undefined;
	for (const segment of segments) {
		if (!segment.inside) {
			if (current && segment.start >= current.generatedEnd) current = undefined;
		} else if (current) current.generatedEnd = Math.max(current.generatedEnd, segment.end);
		else {
			current = {
				originalStart,
				originalEnd,
				generatedStart: segment.start,
				generatedEnd: segment.end,
			};
			ranges.push(current);
		}
	}
	return ranges.filter((range) => range.generatedEnd > range.generatedStart);
}
