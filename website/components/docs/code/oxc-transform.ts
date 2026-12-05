// The bundler's calls on rolldown/experimental, answered by yuku in the browser.
import { parseJavaScriptModule } from '../../../../packages/compiler/src/index.ts';
import { printJavaScript } from '../../../../packages/compiler/src/passes/emit-codegen.ts';

type Diagnostic = { readonly message: string };
type Program = Parameters<typeof printJavaScript>[0];

function parseTypeScript(code: string): { program: Program | null; errors: Diagnostic[] } {
	try {
		// The compiler hands back yuku's own tree under a looser type; the printer takes it as yuku's.
		const program = parseJavaScriptModule(code, 'markless-emitted.ts') as unknown as Program;
		return { program, errors: [] };
	} catch (error) {
		return {
			program: null,
			errors: [{ message: error instanceof Error ? error.message : String(error) }],
		};
	}
}

type Node = {
	readonly type: string;
	readonly start: number;
	readonly source?: { readonly value?: unknown } | null;
};

// The import and re-export sources of oxc's module record, read off the yuku tree.
function moduleRecord(program: unknown) {
	const body = ((program as { body?: Node[] } | null)?.body ?? []) as Node[];
	const request = (node: Node) =>
		typeof node.source?.value === 'string' ? { value: node.source.value } : null;
	return {
		staticImports: body
			.filter((node) => node.type === 'ImportDeclaration')
			.map((node) => ({ start: node.start, moduleRequest: request(node)! })),
		staticExports: body
			.filter(
				(node) =>
					node.type === 'ExportNamedDeclaration' ||
					node.type === 'ExportAllDeclaration' ||
					node.type === 'ExportDefaultDeclaration',
			)
			.map((node) => ({ start: node.start, entries: [{ moduleRequest: request(node) }] })),
	};
}

export function parseSync(_filename: string, code: string) {
	const parsed = parseTypeScript(code);
	return { ...parsed, module: moduleRecord(parsed.program) };
}

export function transformSync(_filename: string, code: string) {
	const { program, errors } = parseTypeScript(code);
	if (!program) return { code: '', errors };
	return { code: printJavaScript(program, {}).code, errors: [] as Diagnostic[] };
}

// Only a server build minifies the inline resumer; the worker compiles for the client.
export function minifySync(): never {
	throw new Error('The <Code> worker cannot minify: it compiles for the client environment only.');
}
