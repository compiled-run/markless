import { forgetCompiledSource } from './compile-cache.ts';
import { forgetParsedSource } from './js-ast.ts';
import { forgetModuleSemantics } from './passes/semantic-graph/shared-ast.ts';

/** Drops what the compiler remembers about a source an edit replaced; asking for it again only costs its compile. */
export function forgetSource(source: string): void {
	forgetCompiledSource(source);
	forgetParsedSource(source);
	forgetModuleSemantics(source);
}
