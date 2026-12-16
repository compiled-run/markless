// Prints the compiler's warning diagnostics once per module source, in the author's file:line terms.
import type { CompilerDiagnostic } from '@markless/compiler';
import { relative } from 'pathe';

type WarnContext = { warn?: (message: string) => void };

export function formatCompilerWarning(
	diagnostic: CompilerDiagnostic,
	input: { readonly filename: string; readonly source: string; readonly root?: string },
): string {
	const span = diagnostic.primarySpan;
	const file = input.root ? relative(input.root, input.filename) : input.filename;
	const before = span && span.filename === input.filename ? input.source.slice(0, span.start) : null;
	const location =
		before === null
			? file
			: `${file}:${before.split('\n').length}:${before.length - before.lastIndexOf('\n')}`;
	return [
		`${diagnostic.code} ${location}: ${diagnostic.message}`,
		diagnostic.suggestions[0]?.message,
		diagnostic.docsUrl,
	]
		.filter((line): line is string => Boolean(line))
		.join('\n  ');
}

type PrintedWarnings = Map<string, { readonly source: string; readonly lines: Set<string> }>;

// Shared by every build's plugin instance in the process: `vp build` loads the app's config twice.
const printedByBuilds: PrintedWarnings = new Map();

export function createCompilerWarningLog() {
	const printedByServer: PrintedWarnings = new Map();
	return {
		report(
			pluginContext: WarnContext,
			input: {
				readonly filename: string;
				readonly source: string;
				readonly root?: string;
				readonly dev?: boolean;
			},
			warnings: ReadonlyArray<CompilerDiagnostic> | undefined,
		): void {
			if (typeof pluginContext.warn !== 'function') return;
			const printed = input.dev === true ? printedByServer : printedByBuilds;
			let seen = printed.get(input.filename);
			// An edited source warns afresh; the same source compiled for another request or environment does not.
			if (seen?.source !== input.source) {
				seen = { source: input.source, lines: new Set() };
				printed.set(input.filename, seen);
			}
			if (!warnings?.length) return;
			for (const diagnostic of warnings) {
				const line = formatCompilerWarning(diagnostic, input);
				if (seen.lines.has(line)) continue;
				seen.lines.add(line);
				pluginContext.warn(line);
			}
		},
	};
}
