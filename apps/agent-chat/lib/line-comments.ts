// Comments on the lines of a diff, and how they travel to the agent. After T3 Code's apps/web/src/reviewCommentContext.ts (MIT).
import type { FileDiffMetadata, SelectedLineRange, SelectionSide } from '@pierre/diffs';
import {
	COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS,
	COMPOSER_CONTEXT_REVIEW_TEXT_MAX_CHARS,
	type ReviewCommentContextRecord,
} from '@t3tools/contracts';
import { formatInlineContextReference } from '@t3tools/client-runtime/composer-editor/inline-context-references';
import { sanitizeComposerContextLabel, toKindScopedComposerContextId } from '@t3tools/shared/composerContextReferences';
import { type DiffExcerptLine, diffChangeMarker, findDiffExcerpt, formatDiffExcerpt } from '@t3tools/shared/diffExcerpt';
import { clampReviewCommentSectionId, clampReviewCommentShortString, clampReviewCommentText } from '@t3tools/shared/reviewCommentFormat';

export interface LineComment {
	readonly id: string;
	/** Which comparison the lines belong to: a turn, a commit, the branch or the uncommitted changes. */
	readonly sectionId: string;
	readonly sectionTitle: string;
	readonly filePath: string;
	readonly startIndex: number;
	readonly endIndex: number;
	readonly rangeLabel: string;
	readonly text: string;
	readonly diff: string;
	readonly fenceLanguage: 'diff';
	readonly selection: { readonly start: number; readonly side: SelectionSide; readonly end: number; readonly endSide: SelectionSide };
}

/** `store.ts L12 to L15`, as the chip above the message and the agent both read it. */
export function commentLabel(comment: LineComment): string {
	const range = /^([+-]?)(\d+)(?: to \1(\d+))?$/u.exec(comment.rangeLabel);
	const lines = range ? `L${range[2]}${range[3] ? ` to L${range[3]}` : ''}${range[1] === '-' ? ' (before)' : ''}` : comment.rangeLabel;
	return `${comment.filePath.split('/').at(-1)} ${lines}`;
}

const contextId = (comment: LineComment) => toKindScopedComposerContextId('review-comment', comment.id);

export function commentRecord(comment: LineComment): ReviewCommentContextRecord {
	return {
		version: 1,
		contextId: contextId(comment),
		kind: 'review-comment',
		label: sanitizeComposerContextLabel(commentLabel(comment), 'review-comment'),
		sectionId: clampReviewCommentSectionId(comment.sectionId),
		sectionTitle: clampReviewCommentShortString(comment.sectionTitle),
		filePath: clampReviewCommentShortString(comment.filePath),
		startIndex: comment.startIndex,
		endIndex: comment.endIndex,
		rangeLabel: clampReviewCommentShortString(comment.rangeLabel),
		text: clampReviewCommentText(comment.text, COMPOSER_CONTEXT_REVIEW_TEXT_MAX_CHARS),
		diff: clampReviewCommentText(comment.diff, COMPOSER_CONTEXT_REVIEW_DIFF_MAX_CHARS),
		fenceLanguage: comment.fenceLanguage,
	};
}

/** The message as sent: its comments first, then what was typed. */
export function withComments(text: string, comments: readonly LineComment[]): string {
	const references = comments.map((comment) => formatInlineContextReference({ kind: 'review-comment', contextId: contextId(comment), label: commentLabel(comment) }));
	return [references.join(' '), text.trim()].filter((part) => part !== '').join('\n\n');
}

function stripTrailingNewline(value: string): string {
	return value.replace(/\r?\n$|\r$/, '');
}

function buildDiffReviewLines(
	fileDiff: FileDiffMetadata,
	includeExpandedContext: boolean,
	slice?: { readonly startIndex: number; readonly endIndex: number },
): ReadonlyArray<DiffExcerptLine> {
	const rows: DiffExcerptLine[] = [];
	let rowIndex = 0;
	let oldContextStart = 1;
	let newContextStart = 1;
	const pushRow = (row: DiffExcerptLine) => {
		if (!slice || (rowIndex >= slice.startIndex && rowIndex <= slice.endIndex)) {
			rows.push(row);
		}
		rowIndex += 1;
	};
	const pushContextGap = (oldStart: number, newStart: number, lineCount: number) => {
		const count = Math.max(0, lineCount);
		const firstOffset = slice ? Math.max(0, slice.startIndex - rowIndex) : 0;
		const lastOffset = slice ? Math.min(count - 1, slice.endIndex - rowIndex) : count - 1;
		for (let offset = firstOffset; offset <= lastOffset; offset += 1) {
			rows.push({
				change: 'context',
				oldLineNumber: oldStart + offset,
				newLineNumber: newStart + offset,
				oldPosition: oldStart + offset,
				newPosition: newStart + offset,
				content: stripTrailingNewline(fileDiff.additionLines[newStart + offset - 1] ?? ''),
			});
		}
		rowIndex += count;
	};

	for (const hunk of fileDiff.hunks) {
		if (includeExpandedContext) {
			const oldHunkStart = hunk.deletionStart + (hunk.deletionCount === 0 ? 1 : 0);
			const newHunkStart = hunk.additionStart + (hunk.additionCount === 0 ? 1 : 0);
			const contextLines = Math.min(oldHunkStart - oldContextStart, newHunkStart - newContextStart);
			pushContextGap(oldContextStart, newContextStart, contextLines);
		}

		// A side with no lines names the line before the hunk.
		let oldLineNumber = hunk.deletionStart + (hunk.deletionCount === 0 ? 1 : 0);
		let newLineNumber = hunk.additionStart + (hunk.additionCount === 0 ? 1 : 0);
		let deletionLineIndex = hunk.deletionLineIndex;
		let additionLineIndex = hunk.additionLineIndex;

		for (const segment of hunk.hunkContent) {
			if (segment.type === 'context') {
				for (let index = 0; index < segment.lines; index += 1) {
					pushRow({
						change: 'context',
						oldLineNumber,
						newLineNumber,
						oldPosition: oldLineNumber,
						newPosition: newLineNumber,
						content: stripTrailingNewline(
							fileDiff.additionLines[additionLineIndex] ??
								fileDiff.deletionLines[deletionLineIndex] ??
								'',
						),
					});
					oldLineNumber += 1;
					newLineNumber += 1;
					deletionLineIndex += 1;
					additionLineIndex += 1;
				}
				continue;
			}

			for (let index = 0; index < segment.deletions; index += 1) {
				pushRow({
					change: 'delete',
					oldLineNumber,
					newLineNumber: null,
					oldPosition: oldLineNumber,
					newPosition: newLineNumber,
					content: stripTrailingNewline(fileDiff.deletionLines[deletionLineIndex] ?? ''),
				});
				oldLineNumber += 1;
				deletionLineIndex += 1;
			}

			for (let index = 0; index < segment.additions; index += 1) {
				pushRow({
					change: 'add',
					oldLineNumber: null,
					newLineNumber,
					oldPosition: oldLineNumber,
					newPosition: newLineNumber,
					content: stripTrailingNewline(fileDiff.additionLines[additionLineIndex] ?? ''),
				});
				newLineNumber += 1;
				additionLineIndex += 1;
			}
		}

		oldContextStart = hunk.deletionStart + hunk.deletionCount;
		newContextStart = hunk.additionStart + hunk.additionCount;
		if (hunk.deletionCount === 0) oldContextStart += 1;
		if (hunk.additionCount === 0) newContextStart += 1;
	}

	if (includeExpandedContext) {
		const trailingLines = Math.min(
			fileDiff.deletionLines.length - oldContextStart + 1,
			fileDiff.additionLines.length - newContextStart + 1,
		);
		pushContextGap(oldContextStart, newContextStart, trailingLines);
	}

	return rows;
}

function getDiffReviewSelectionPoint(
	line: DiffExcerptLine,
): { lineNumber: number; side: SelectionSide } | null {
	if (line.change === 'delete' && line.oldLineNumber !== null) {
		return { lineNumber: line.oldLineNumber, side: 'deletions' };
	}
	if (line.newLineNumber !== null) {
		return { lineNumber: line.newLineNumber, side: 'additions' };
	}
	if (line.oldLineNumber !== null) {
		return { lineNumber: line.oldLineNumber, side: 'deletions' };
	}
	return null;
}


export function restoreDiffReviewCommentRange(
	fileDiff: FileDiffMetadata,
	comment: LineComment,
): SelectedLineRange | null {
	// A refresh can move the quoted lines; follow them before trusting the stored line numbers.
	const moved = relocateDiffReviewComment(fileDiff, comment)?.selection;
	if (moved) return moved;
	if (comment.selection) return comment.selection;

	const includeExpandedContext = !fileDiff.isPartial;
	const startLine = buildDiffReviewLines(fileDiff, includeExpandedContext, {
		startIndex: comment.startIndex,
		endIndex: comment.startIndex,
	})[0];
	const endLine =
		comment.endIndex === comment.startIndex
			? startLine
			: buildDiffReviewLines(fileDiff, includeExpandedContext, {
					startIndex: comment.endIndex,
					endIndex: comment.endIndex,
				})[0];
	if (!startLine || !endLine) return null;
	const start = getDiffReviewSelectionPoint(startLine);
	const end = getDiffReviewSelectionPoint(endLine);
	if (!start || !end) return null;
	return {
		start: start.lineNumber,
		side: start.side,
		end: end.lineNumber,
		endSide: end.side,
	};
}

function findDiffReviewLineIndex(
	fileDiff: FileDiffMetadata,
	lineNumber: number,
	side: SelectionSide | undefined,
	includeExpandedContext = !fileDiff.isPartial,
): number {
	const findOnSide = (selectedSide: 'left' | 'right') => {
		let rowIndex = 0;
		let oldContextStart = 1;
		let newContextStart = 1;
		const findContextIndex = (oldStart: number, newStart: number, lineCount: number) => {
			const count = Math.max(0, lineCount);
			const selectedStart = selectedSide === 'left' ? oldStart : newStart;
			const offset = lineNumber - selectedStart;
			return offset >= 0 && offset < count ? rowIndex + offset : -1;
		};

		for (const hunk of fileDiff.hunks) {
			if (includeExpandedContext) {
				const oldContextEnd = hunk.deletionStart + (hunk.deletionCount === 0 ? 1 : 0);
				const newContextEnd = hunk.additionStart + (hunk.additionCount === 0 ? 1 : 0);
				const contextLines = Math.min(
					oldContextEnd - oldContextStart,
					newContextEnd - newContextStart,
				);
				const contextIndex = findContextIndex(oldContextStart, newContextStart, contextLines);
				if (contextIndex >= 0) return contextIndex;
				rowIndex += Math.max(0, contextLines);
			}

			let oldLineNumber = hunk.deletionStart;
			let newLineNumber = hunk.additionStart;
			for (const segment of hunk.hunkContent) {
				if (segment.type === 'context') {
					const contextIndex = findContextIndex(oldLineNumber, newLineNumber, segment.lines);
					if (contextIndex >= 0) return contextIndex;
					rowIndex += segment.lines;
					oldLineNumber += segment.lines;
					newLineNumber += segment.lines;
					continue;
				}

				if (
					selectedSide === 'left' &&
					lineNumber >= oldLineNumber &&
					lineNumber < oldLineNumber + segment.deletions
				) {
					return rowIndex + lineNumber - oldLineNumber;
				}
				rowIndex += segment.deletions;
				oldLineNumber += segment.deletions;

				if (
					selectedSide === 'right' &&
					lineNumber >= newLineNumber &&
					lineNumber < newLineNumber + segment.additions
				) {
					return rowIndex + lineNumber - newLineNumber;
				}
				rowIndex += segment.additions;
				newLineNumber += segment.additions;
			}

			oldContextStart = hunk.deletionStart + hunk.deletionCount;
			newContextStart = hunk.additionStart + hunk.additionCount;
			if (hunk.deletionCount === 0) oldContextStart += 1;
			if (hunk.additionCount === 0) newContextStart += 1;
		}

		if (!includeExpandedContext) return -1;
		const trailingLines = Math.min(
			fileDiff.deletionLines.length - oldContextStart + 1,
			fileDiff.additionLines.length - newContextStart + 1,
		);
		return findContextIndex(oldContextStart, newContextStart, trailingLines);
	};

	const selectedSide = side === 'deletions' ? 'left' : 'right';
	const preferredIndex = findOnSide(selectedSide);
	return preferredIndex >= 0
		? preferredIndex
		: findOnSide(selectedSide === 'left' ? 'right' : 'left');
}


function formatDiffReviewRangeLabel(lines: ReadonlyArray<DiffExcerptLine>): string {
	const firstLine = lines[0];
	const lastLine = lines.at(-1);
	if (!firstLine || !lastLine) return 'line';
	const firstNumber = firstLine.newLineNumber ?? firstLine.oldLineNumber;
	const lastNumber = lastLine.newLineNumber ?? lastLine.oldLineNumber;
	if (firstNumber === null || lastNumber === null || firstNumber > lastNumber) {
		return lines.length === 1 ? 'line' : `${lines.length} lines`;
	}

	const firstMarker = diffChangeMarker(firstLine.change).trim();
	const marker =
		firstMarker.length > 0 && lines.every((line) => line.change === firstLine.change)
			? firstMarker
			: '';
	return firstNumber === lastNumber
		? `${marker}${firstNumber}`
		: `${marker}${firstNumber} to ${marker}${lastNumber}`;
}


export function buildDiffReviewComment(input: {
	id: string;
	sectionId: string;
	sectionTitle: string;
	filePath: string;
	fileDiff: FileDiffMetadata;
	range: SelectedLineRange;
	text: string;
}): LineComment | null {
	const includeExpandedContext = !input.fileDiff.isPartial;
	const startIndex = findDiffReviewLineIndex(
		input.fileDiff,
		input.range.start,
		input.range.side,
		includeExpandedContext,
	);
	const endIndex = findDiffReviewLineIndex(
		input.fileDiff,
		input.range.end,
		input.range.endSide ?? input.range.side,
		includeExpandedContext,
	);
	if (startIndex < 0 || endIndex < 0) return null;

	const normalizedStartIndex = Math.min(startIndex, endIndex);
	const normalizedEndIndex = Math.max(startIndex, endIndex);
	const startSide = input.range.side ?? 'additions';
	const endSide = input.range.endSide ?? startSide;
	const selection =
		startIndex > endIndex
			? { start: input.range.end, side: endSide, end: input.range.start, endSide: startSide }
			: { start: input.range.start, side: startSide, end: input.range.end, endSide };
	const selectedLines = buildDiffReviewLines(input.fileDiff, includeExpandedContext, {
		startIndex: normalizedStartIndex,
		endIndex: normalizedEndIndex,
	});
	return {
		id: input.id,
		sectionId: input.sectionId,
		sectionTitle: input.sectionTitle,
		filePath: input.filePath,
		startIndex: normalizedStartIndex,
		endIndex: normalizedEndIndex,
		rangeLabel: formatDiffReviewRangeLabel(selectedLines),
		text: input.text.trim(),
		diff: formatDiffExcerpt(selectedLines),
		fenceLanguage: 'diff',
		selection,
	};
}

/** Moves a diff comment to the rows it quotes in a refreshed diff, or null when they are gone. */
export function relocateDiffReviewComment(
	fileDiff: FileDiffMetadata,
	comment: LineComment,
): LineComment | null {
	const quoted = (diff: string) => diff.replace(/^@@.*(\n|$)/gm, '');
	// Unmoved lines stay put, even when a repeated copy sits nearer the old row index.
	const inPlace = comment.selection
		? buildDiffReviewComment({ ...comment, fileDiff, range: comment.selection })
		: null;
	if (inPlace && quoted(inPlace.diff) === quoted(comment.diff)) return inPlace;
	const rows = buildDiffReviewLines(fileDiff, !fileDiff.isPartial);
	const found = findDiffExcerpt(rows, comment.diff, comment.startIndex);
	if (!found) return null;
	const start = getDiffReviewSelectionPoint(rows[found.startIndex]!);
	const end = getDiffReviewSelectionPoint(rows[found.endIndex]!);
	if (!start || !end) return null;
	return buildDiffReviewComment({
		id: comment.id,
		sectionId: comment.sectionId,
		sectionTitle: comment.sectionTitle,
		filePath: comment.filePath,
		text: comment.text,
		fileDiff,
		range: { start: start.lineNumber, side: start.side, end: end.lineNumber, endSide: end.side },
	});
}
