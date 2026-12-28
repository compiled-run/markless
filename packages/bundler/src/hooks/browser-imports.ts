import type { LinkResolveContext } from '../link-driver.ts';
import type { MarklessHookContext } from './hook-context.ts';
import { importsIn, leadsToPackageSource } from './server-module-imports.ts';

/**
 * What one source file imports for the browser, before any page asks for it: its value imports without those Vite
 * must not pre-bundle. Read from the parse alone, since a compile of every file would hold up the first page.
 */
export async function browserImportsOf(
	ctx: MarklessHookContext,
	resolveContext: LinkResolveContext,
	file: string,
	source: string,
	envDir: string | undefined,
): Promise<string[]> {
	const imports = [...new Set(importsIn(file, source).map(({ specifier }) => specifier))];
	const kept = new Set(await importsNotToBundle(ctx, resolveContext, file, imports, envDir));
	return imports.filter((specifier) => !kept.has(specifier));
}

/** Those of a module's imports that lead to code only a server runs, or to a package that ships Markless source. */
export async function importsNotToBundle(
	ctx: MarklessHookContext,
	resolveContext: LinkResolveContext,
	file: string,
	specifiers: readonly string[],
	envDir: string | undefined,
): Promise<readonly string[]> {
	const walk = {
		root: ctx.getRoot(),
		envDir,
		packages: ctx.state.packageVerdicts,
		targets: ctx.state.appImportTargets,
		sources: ctx.sources,
	};
	const imports = specifiers.map((source) => ({ source }));
	const serverOnly =
		(await ctx.internalOptions.serverModuleImports?.(resolveContext, file, imports, walk)) ??
		[];
	const others = specifiers.filter((specifier) => !serverOnly.includes(specifier));
	const shipSource = await Promise.all(
		others.map((specifier) => leadsToPackageSource(resolveContext, file, specifier, walk)),
	);
	return [...serverOnly, ...others.filter((_, index) => shipSource[index])];
}
