// Turns the server's git patches into the files a diff view shows. After T3 Code's apps/web/src/lib/diffRendering.ts (MIT).
import type { FileDiffMetadata } from '@pierre/diffs';
import { parsePatchFiles } from '@pierre/diffs/utils/parsePatchFiles';
import type { ReviewDiffFileStat } from '@t3tools/contracts';

export interface DiffFile {
	readonly key: string;
	readonly path: string;
	readonly version: number;
	/** The file is listed and its patch has not arrived. */
	readonly isPending: boolean;
	readonly diff: FileDiffMetadata;
}

export type ParsedPatch =
	| { readonly kind: 'files'; readonly files: readonly FileDiffMetadata[] }
	| { readonly kind: 'raw'; readonly text: string; readonly reason: string };

export function hashText(input: string): number {
	let hash = 0x811c9dc5;
	for (let index = 0; index < input.length; index += 1) hash = Math.imul(hash ^ input.charCodeAt(index), 0x01000193) >>> 0;
	return hash;
}

export const pathOf = (diff: FileDiffMetadata): string => diff.name ?? diff.prevName ?? '';
export const previousPathOf = (diff: FileDiffMetadata): string => diff.prevName ?? diff.name ?? '';

// A git patch leaves out the lines between hunks, so the rows count on from the hunk before.
function withoutGaps(file: FileDiffMetadata): FileDiffMetadata {
	if (!file.isPartial) return file;
	let splitLineStart = 0;
	let unifiedLineStart = 0;
	const hunks = file.hunks.map((hunk) => {
		const placed = { ...hunk, splitLineStart, unifiedLineStart };
		splitLineStart += hunk.splitLineCount;
		unifiedLineStart += hunk.unifiedLineCount;
		return placed;
	});
	return { ...file, hunks, splitLineCount: splitLineStart, unifiedLineCount: unifiedLineStart };
}

export function parsePatch(patch: string, scope: string): ParsedPatch | null {
	if (patch.trim() === '') return null;
	try {
		const files = parsePatchFiles(patch, { cacheKeyPrefix: `${scope}:${patch.length}:${hashText(patch).toString(36)}` })
			.flatMap((parsed) => parsed.files)
			.map(withoutGaps);
		return files.length > 0 ? { kind: 'files', files } : { kind: 'raw', text: patch, reason: 'Unsupported diff format. Showing raw patch.' };
	} catch {
		return { kind: 'raw', text: patch, reason: 'Failed to parse patch. Showing raw patch.' };
	}
}

/** The row of a file whose patch has not been read yet. */
export function pendingDiff(file: ReviewDiffFileStat, scope: string): FileDiffMetadata {
	return {
		name: file.path,
		...(file.previousPath ? { prevName: file.previousPath } : {}),
		type: file.changeType ?? (file.previousPath ? 'rename-changed' : 'change'),
		hunks: [],
		additionLines: [],
		deletionLines: [],
		additionCharacterCount: 0,
		deletionCharacterCount: 0,
		splitLineCount: 0,
		unifiedLineCount: 0,
		isPartial: true,
		cacheKey: `${scope}:${file.path}:pending`,
	};
}

const versions = new WeakMap<FileDiffMetadata, number>();
function versionOf(diff: FileDiffMetadata): number {
	let version = versions.get(diff);
	if (version === undefined) {
		version = hashText(JSON.stringify([diff.name, diff.prevName, diff.type, diff.isPartial, diff.hunks, diff.additionLines, diff.deletionLines]));
		versions.set(diff, version);
	}
	return version;
}

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
export const sortedByPath = <T,>(files: readonly T[], path: (file: T) => string): T[] => files.toSorted((a, b) => byName.compare(path(a), path(b)));

/** A file keeps its key while its patch loads and changes, so it stays folded, open and in place. */
export function diffFiles(diffs: readonly FileDiffMetadata[]): DiffFile[] {
	const seen = new Map<string, number>();
	return diffs.map((diff) => {
		const paths = JSON.stringify([previousPathOf(diff), pathOf(diff)]);
		const occurrence = seen.get(paths) ?? 0;
		seen.set(paths, occurrence + 1);
		return { key: `${paths}:${occurrence}`, path: pathOf(diff), version: versionOf(diff), isPending: diff.cacheKey?.endsWith(':pending') === true, diff };
	});
}

export function lineTotals(diffs: readonly FileDiffMetadata[]): { additions: number; deletions: number } {
	let additions = 0;
	let deletions = 0;
	for (const hunk of diffs.flatMap((diff) => diff.hunks)) {
		additions += hunk.additionLines;
		deletions += hunk.deletionLines;
	}
	return { additions, deletions };
}

const oneDigit = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
/** 950, 1.2k, 34k, 2.3m: the counts beside a file and above the diff. */
export function shortCount(value: number): string {
	if (value < 1000) return oneDigit.format(value);
	if (value < 999_500) return `${oneDigit.format(value < 10_000 ? Math.round(value / 100) / 10 : Math.round(value / 1000))}k`;
	return `${oneDigit.format(value < 10_000_000 ? Math.round(value / 100_000) / 10 : Math.round(value / 1_000_000))}m`;
}

const withoutSpaces = (line: string) => line.replace(/\s/g, '');
const linesOf = (contents: string) => contents.match(/[^\n]*\n|[^\n]+$/g) ?? [];
// A side with no lines names the line before the hunk.
const endOf = (start: number, count: number) => (count === 0 ? start : start - 1 + count);

/** Whether two whole files are still the ones a patch was made from; opening its gaps with others would show wrong lines. */
export function matchesPatch(diff: FileDiffMetadata, oldContents: string, newContents: string): boolean {
	const last = diff.hunks.at(-1);
	if (last === undefined) return true;
	const oldLines = linesOf(oldContents);
	const newLines = linesOf(newContents);
	const sideMatches = (patch: readonly string[], from: number, file: readonly string[], start: number, count: number) => {
		const first = endOf(start, count) - count;
		for (let offset = 0; offset < count; offset += 1) {
			const line = file[first + offset];
			const expected = patch[from + offset];
			if (line === undefined || expected === undefined || withoutSpaces(line) !== withoutSpaces(expected)) return false;
		}
		return true;
	};
	return (
		diff.hunks.every(
			(hunk) =>
				sideMatches(diff.deletionLines, hunk.deletionLineIndex, oldLines, hunk.deletionStart, hunk.deletionCount) &&
				sideMatches(diff.additionLines, hunk.additionLineIndex, newLines, hunk.additionStart, hunk.additionCount),
		) &&
		oldLines.length - endOf(last.deletionStart, last.deletionCount) === newLines.length - endOf(last.additionStart, last.additionCount)
	);
}
