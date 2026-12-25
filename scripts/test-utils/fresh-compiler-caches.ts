// Test files that share a worker share the compiler's modules; none may get a parse or a compile another file caused.
import { clearCompileCache } from '../../packages/compiler/src/compile-cache.ts';
import { resetParseCache } from '../../packages/compiler/src/js-ast.ts';

clearCompileCache();
resetParseCache();
