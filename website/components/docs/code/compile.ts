// Compiles the files of one <Code> block into modules the frame can link. Runs in the
// compile worker in the browser and under Node in tests; the browser build swaps the
// compiler's native parser, analyzer and printer for their WebAssembly builds.
import { normalizeMarklessDevError } from '../../../../packages/bundler/src/dev-error/index.ts';
import {
	createBlockBuilder,
	ModuleBuildError,
	type BlockBuilder,
	type BuildReport,
	type SourceHost,
} from './bundle-host.ts';
import type { CodeDiagnostic, CodeFile, CompileOutcome } from './protocol.ts';
import type { CompilerDiagnostic } from '../../../../packages/compiler/src/index.ts';

export { importSites } from './import-sites.ts';

/** The file a block runs: its first `.tsui`, whose default export is the component shown. */
export function entryFile(files: readonly CodeFile[]): CodeFile | undefined {
	return files.find((file) => file.name.endsWith('.tsui'));
}

function diagnosticsOf(error: unknown, file: string): CodeDiagnostic[] {
	const payload = normalizeMarklessDevError(error, { id: file });
	const loc = (error as { loc?: { line?: number; column?: number } } | null)?.loc;
	if (payload.diagnostics.length === 0)
		return [
			{
				file,
				line: loc?.line ?? 0,
				column: loc?.column ?? 0,
				message: payload.details,
			},
		];
	return payload.diagnostics.map((diagnostic) => {
		const detail = [diagnostic.why, diagnostic.suggestion].filter(Boolean).join('\n');
		return {
			file,
			line: diagnostic.line ?? loc?.line ?? 1,
			column: diagnostic.column ?? loc?.column ?? 1,
			message: diagnostic.code.startsWith('MARKLESS_DEV_RUNTIME_ERROR')
				? diagnostic.message
				: `${diagnostic.code}: ${diagnostic.message}`,
			...(detail ? { detail } : {}),
		};
	});
}

function warningAt(warning: CompilerDiagnostic, file: CodeFile, path: string): CodeDiagnostic {
	const span = warning.primarySpan;
	const start = span?.filename === path ? span.start : undefined;
	const before = start === undefined ? '' : file.code.slice(0, start);
	const detail = [warning.why, warning.suggestions[0]?.message].filter(Boolean).join('\n');
	return {
		file: file.name,
		line: start === undefined ? 0 : before.split('\n').length,
		column: start === undefined ? 0 : start - before.lastIndexOf('\n'),
		message: `${warning.code}: ${warning.message}`,
		severity: 'warning',
		...(detail ? { detail } : {}),
		...(start !== undefined && span ? { start, end: span.end } : {}),
	};
}

/** Compiles one block edit after edit, rebuilding only what each edit changed. */
export type BlockCompiler = {
	/** Compiles every file and what it imports; a failure reports the block file it happened in. */
	compile(files: readonly CodeFile[]): Promise<CompileOutcome>;
	readonly lastBuild: BuildReport;
	/** The compile and emitted manifest of the entry file, from the last build of `files`. */
	entryCompile(files: readonly CodeFile[]): ReturnType<BlockBuilder['compiled']>;
	/** The warnings the last build of `files` raised in the block's `.tsui` files, each at the span it names. */
	warnings(files: readonly CodeFile[]): CodeDiagnostic[];
};

export function createBlockCompiler(host: SourceHost, buildId: string): BlockCompiler {
	const builder = createBlockBuilder(host, buildId);
	return {
		get lastBuild() {
			return builder.lastBuild;
		},
		async entryCompile(files) {
			const entry = entryFile(files);
			return entry ? builder.compiled(`${host.codeDir}${entry.name}`) : undefined;
		},
		warnings(files) {
			return files.flatMap((file) =>
				file.name.endsWith('.tsui')
					? builder.warnings(`${host.codeDir}${file.name}`).map((warning) => warningAt(warning, file, `${host.codeDir}${file.name}`))
					: [],
			);
		},
		async compile(files) {
			const entry = entryFile(files);
			if (!entry)
				return {
					ok: false,
					diagnostics: [
						{
							file: files[0]?.name ?? '',
							line: 1,
							column: 1,
							message:
								'A Code block needs one .tsui file whose default export is the component to show.',
						},
					],
				};
			try {
				const modules = await builder.build(files);
				return { ok: true, entry: `${host.codeDir}${entry.name}`, codeDir: host.codeDir, modules };
			} catch (error) {
				const at = error instanceof ModuleBuildError ? error.moduleId : '';
				const path = at.replace(/\?.*$/, '');
				const file = path.startsWith(host.codeDir) ? path.slice(host.codeDir.length) : '';
				return {
					ok: false,
					diagnostics: diagnosticsOf(
						error instanceof ModuleBuildError ? error.cause : error,
						file,
					),
				};
			}
		},
	};
}

/** Compiles every file and what it imports from nothing; a failure reports the block file it happened in. */
export function compileFiles(
	files: readonly CodeFile[],
	buildId: string,
	host: SourceHost,
): Promise<CompileOutcome> {
	return createBlockCompiler(host, buildId).compile(files);
}
