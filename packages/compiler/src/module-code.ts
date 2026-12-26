// Reading plain JavaScript without the compiler behind it: the bundler's chunk workers load this on every start.
export { parseJavaScriptModule, type JavaScriptAstNode } from './js-ast.ts';
export {
	callsImportedOrFreeName,
	importedOrFreeNameCalls,
	type ImportedOrFreeNameCall,
} from './module-free-calls.ts';
