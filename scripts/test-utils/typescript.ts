import { createFileSystemLayer } from 'typescript/fs';
import {
	API,
	type Diagnostic,
	flattenDiagnosticMessage,
	JsxEmit,
	ModuleKind,
	ModuleResolutionKind,
	type Program,
	ScriptTarget,
} from 'typescript/sync';

export type CompilerOptions = Parameters<API['createProgram']>[1];

/** What the type tests check with, unless a test names something else. */
export const STRICT_OPTIONS: CompilerOptions = {
	module: ModuleKind.ESNext,
	moduleResolution: ModuleResolutionKind.Bundler,
	noEmit: true,
	skipLibCheck: true,
	strict: true,
	target: ScriptTarget.ES2023,
};

/** Type-checks `rootFiles`; `sources` are files that exist only for this check. */
export function typeDiagnostics(
	rootFiles: readonly string[],
	compilerOptions: CompilerOptions = STRICT_OPTIONS,
	sources: ReadonlyMap<string, string> = new Map(),
): readonly Diagnostic[] {
	using api = new API({});
	using snapshot = api.createSnapshot({
		fileSystem: createFileSystemLayer([...sources]),
		createPrograms: [{ rootFiles, compilerOptions }],
	});
	const program: Program = snapshot.operation.createdPrograms[0];
	return [
		...program.getProgramDiagnostics(),
		...program.getSyntacticDiagnostics(),
		...program.getGlobalDiagnostics(),
		...program.getSemanticDiagnostics(),
	];
}

/** The syntax errors in `code`, read as a `.tsx` module. */
export function syntaxErrors(code: string): readonly string[] {
	using api = new API({});
	const { diagnostics } = api.transpileModule(code, {
		fileName: 'module.tsx',
		reportDiagnostics: true,
		compilerOptions: { jsx: JsxEmit.Preserve, target: ScriptTarget.ES2022 },
	});
	return messages(diagnostics ?? []);
}

export function messages(diagnostics: readonly Diagnostic[]): string[] {
	return diagnostics.map((diagnostic) => flattenDiagnosticMessage(diagnostic, '\n'));
}
