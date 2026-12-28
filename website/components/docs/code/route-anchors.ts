// A routed block's links to its own `[param]` pages, checked and lowered against the block's own pages/ files, as an app's build does against the app's.
import { buildRouteManifestFromFileIds } from '../../../../packages/router/src/route-manifest.ts';
import { transformAnchorSource, type RoutePatternMap } from '../../../../packages/router/src/vite/anchor-transform.ts';
import { parseSource } from '../../../../packages/router/src/vite/tsrx-ast.ts';
import type { CodeDiagnostic, CodeFile } from './protocol.ts';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The block's files with each route-pattern link lowered to its address, or the router's refusal for each file it refuses. */
export function lowerRouteAnchors(
	files: readonly CodeFile[],
): { readonly files: readonly CodeFile[] } | { readonly problems: readonly CodeDiagnostic[] } {
	let patterns: RoutePatternMap;
	try {
		const manifest = buildRouteManifestFromFileIds(files.map((file) => file.name));
		patterns = new Map(manifest.routes.filter((route) => route.params.length > 0).map((route) => [route.pattern, route.params]));
	} catch (error) {
		return { problems: [{ file: '', line: 0, column: 0, message: messageOf(error) }] };
	}
	const problems: CodeDiagnostic[] = [];
	const lowered = files.map((file) => {
		if (!file.name.endsWith('.tsui')) return file;
		let ast: ReturnType<typeof parseSource>['program'];
		try {
			ast = parseSource(file.code, file.name).program;
		} catch {
			// A file that does not parse is the compiler's to report, with its line.
			return file;
		}
		try {
			const code = transformAnchorSource(file.code, ast, patterns);
			return code === file.code ? file : { name: file.name, code };
		} catch (error) {
			problems.push({ file: file.name, line: 0, column: 0, message: messageOf(error) });
			return file;
		}
	});
	return problems.length > 0 ? { problems } : { files: lowered };
}
