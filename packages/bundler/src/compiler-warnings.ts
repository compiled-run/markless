// Prints the compiler's warnings, one message per kind with its places in the author's file:line terms.
import type { CompilerDiagnostic } from '@markless/compiler';
import { relative } from 'pathe';

type WarnContext = { warn?: (message: string) => void };

type WarnedModule = { readonly filename: string; readonly source: string; readonly root?: string };

export type PlacedCompilerWarning = Pick<CompilerDiagnostic, 'code' | 'title' | 'message' | 'why' | 'docsUrl'> & {
	readonly place: string;
	readonly suggestion?: string;
};

function placeWarning(diagnostic: CompilerDiagnostic, input: WarnedModule): PlacedCompilerWarning {
	const span = diagnostic.primarySpan;
	const file = input.root ? relative(input.root, input.filename) : input.filename;
	const before = span && span.filename === input.filename ? input.source.slice(0, span.start) : null;
	const { code, title, message, why, docsUrl } = diagnostic;
	return {
		code,
		title,
		message,
		why,
		docsUrl,
		suggestion: diagnostic.suggestions[0]?.message,
		place:
			before === null
				? file
				: `${file}:${before.split('\n').length}:${before.length - before.lastIndexOf('\n')}`,
	};
}

/** One message for each kind of warning, in the order the kinds first came up. */
export function formatCompilerWarnings(warnings: ReadonlyArray<PlacedCompilerWarning>): string[] {
	const kinds = new Map<string, PlacedCompilerWarning[]>();
	for (const warning of warnings) {
		const places = kinds.get(warning.code);
		if (places) places.push(warning);
		else kinds.set(warning.code, [warning]);
	}
	return [...kinds.values()].map((places) => {
		const [first] = places as [PlacedCompilerWarning];
		const same = (field: 'title' | 'suggestion') =>
			places.every((warning) => warning[field] === first[field]);
		// A title or a suggestion that names one place's own values would mislead at the others.
		const lines =
			places.length === 1
				? [`${first.code} ${first.place}: ${first.message}`, first.suggestion]
				: [
						same('title')
							? `${first.code}: ${first.title} (${places.length} places)`
							: `${first.code} (${places.length} places)`,
						...places.map(({ place, title }) => (same('title') ? place : `${place} ${title}`)),
						same('suggestion') ? first.suggestion : first.why,
					];
		return [...lines, first.docsUrl].filter((line): line is string => Boolean(line)).join('\n  ');
	});
}

type PrintedWarnings = Map<string, { readonly source: string; readonly seen: Set<string> }>;

/** What a build in another process has already printed, for this one not to say again. */
export type PrintedCompilerWarnings = ReadonlyArray<{
	readonly filename: string;
	readonly source: string;
	readonly seen: ReadonlyArray<string>;
}>;

// Shared by every build's plugin instance in the process: `vp build` loads the app's config twice.
const printedByBuilds: PrintedWarnings = new Map();

export function createCompilerWarningLog() {
	const printedByServer: PrintedWarnings = new Map();
	let waiting: PlacedCompilerWarning[] = [];
	const print = (pluginContext: WarnContext, warnings: ReadonlyArray<PlacedCompilerWarning>) => {
		for (const message of formatCompilerWarnings(warnings)) pluginContext.warn?.(message);
	};
	return {
		/** A dev server prints a module's warnings as it compiles; a build keeps them for `flush`. */
		report(
			pluginContext: WarnContext,
			input: WarnedModule & { readonly dev?: boolean },
			warnings: ReadonlyArray<CompilerDiagnostic> | undefined,
		): void {
			if (typeof pluginContext.warn !== 'function') return;
			const printed = input.dev === true ? printedByServer : printedByBuilds;
			let known = printed.get(input.filename);
			// An edited source warns afresh; the same source compiled for another request or environment does not.
			if (known?.source !== input.source) {
				known = { source: input.source, seen: new Set() };
				printed.set(input.filename, known);
			}
			const fresh: PlacedCompilerWarning[] = [];
			for (const diagnostic of warnings ?? []) {
				const warning = placeWarning(diagnostic, input);
				const key = `${warning.code} ${warning.place}: ${warning.message}`;
				if (known.seen.has(key)) continue;
				known.seen.add(key);
				fresh.push(warning);
			}
			if (input.dev === true) print(pluginContext, fresh);
			else waiting.push(...fresh);
		},
		flush(pluginContext: WarnContext): void {
			const warnings = waiting;
			waiting = [];
			print(pluginContext, warnings);
		},
		printed: (): PrintedCompilerWarnings =>
			[...printedByBuilds]
				.filter(([, { seen }]) => seen.size > 0)
				.map(([filename, { source, seen }]) => ({ filename, source, seen: [...seen] })),
		adopt(printed: PrintedCompilerWarnings): void {
			for (const { filename, source, seen } of printed)
				printedByBuilds.set(filename, { source, seen: new Set(seen) });
		},
	};
}
