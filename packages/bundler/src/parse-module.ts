import { parse, type Diagnostic, type ModuleExportName, type SourceFile } from '@markless/yuku/yuku';

export interface ParsedModule {
	readonly file: SourceFile;
	readonly program: SourceFile['program'];
	readonly errors: readonly Diagnostic[];
}

export function parseModule(code: string, path = 'module.js'): ParsedModule {
	const file = parse(code, { path, analyze: true });
	return {
		file,
		errors: file.diagnostics.filter(({ severity }) => severity === 'error'),
		get program() {
			return file.program;
		},
	};
}

export function moduleExportName(node: ModuleExportName): string {
	return node.type === 'Identifier' ? node.name : node.value;
}
