import { createHash } from 'node:crypto';
import { analyzeModule, findAll, type AnalyzedModule } from '@markless/compiler';
import { BindingFlags } from 'yuku';
import { TSRX_SOURCE_FILE } from '../virtual-ids.ts';

type Ast = { readonly type: string; readonly start: number; readonly end: number } & Record<string, unknown>;

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);

/**
 * A call made directly in the body of an exported function the build runs (spec 16, "Calls inside a chosen call"):
 * its callee is a plain name, and the function's parameters are plain names it never reassigns, so the page can key
 * what the call made by the values the function was called with.
 */
export type InsideSite = {
	readonly module: string;
	/** The module's source as analysed: the page's copy is rewritten only when it is these same bytes. */
	readonly sourceHash: string;
	readonly start: number;
	readonly end: number;
	readonly calleeEnd: number;
	readonly callee: string;
	/** The function's parameters as the page names them, whose values pick the stored result. */
	readonly parameters: readonly string[];
};

export const sourceHashOf = (source: string) => createHash('sha256').update(source).digest('hex');

export function insideSites(file: string, source: string, exportName: string): InsideSite[] {
	if (TSRX_SOURCE_FILE.test(file)) return [];
	let module: AnalyzedModule;
	try {
		module = analyzeModule(source, { path: file });
	} catch {
		return [];
	}
	const fn = exportedFunction(module, exportName);
	if (!fn) return [];
	const parameters = fn.params as Ast[];
	const named = parameters.every(
		(parameter) =>
			parameter.type === 'Identifier' &&
			!module.bindingOf(parameter as never)?.references.some((reference) => reference.isWrite),
	);
	if (!named) return [];
	const sourceHash = sourceHashOf(source);
	return (findAll(fn.body as never, 'CallExpression') as unknown as Ast[]).flatMap((call) => {
		const callee = call.callee as Ast;
		const args = call.arguments as Ast[];
		if (call.optional || callee.type !== 'Identifier' || args.some((arg) => arg.type === 'SpreadElement')) return [];
		if (enclosingFunction(module, call) !== fn) return [];
		return [
			{
				module: file,
				sourceHash,
				start: call.start,
				end: call.end,
				calleeEnd: callee.end,
				callee: String(callee.name),
				parameters: parameters.map((parameter) => String(parameter.name)),
			},
		];
	});
}

// A top-level function declaration exported under its own name.
function exportedFunction(module: AnalyzedModule, exportName: string): Ast | null {
	for (const fn of findAll(module.program, 'FunctionDeclaration') as unknown as Ast[]) {
		const id = fn.id as Ast | null;
		const parent = module.parentOf(fn as never) as Ast | null;
		const topLevel = parent?.type === 'Program' || (parent?.type === 'ExportNamedDeclaration' && module.parentOf(parent as never)?.type === 'Program');
		if (!id || id.name !== exportName || !topLevel) continue;
		const binding = module.bindingOf(id as never);
		if (binding?.has(BindingFlags.Exported)) return fn;
	}
	return null;
}

function enclosingFunction(module: AnalyzedModule, node: Ast): Ast | null {
	for (const ancestor of module.ancestors(node as never) as Iterable<Ast>) if (FUNCTIONS.has(ancestor.type)) return ancestor;
	return null;
}
