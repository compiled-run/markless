import { isAbsolute } from 'node:path';
import type { Plugin } from 'rolldown';
import type { LinkResolveContext } from '../link-driver.ts';
import { isNodeBuiltinSpecifier } from '../vite/browser-node-guard.ts';
import { workCountPlugin, type RunInsideSite } from './work-count.ts';

export type RunFileInput = {
	/** The module whose export the call names. */
	readonly entry: string;
	/** Modules that exist only in the build, by id: a same-file function moved into a module of its own. */
	readonly virtualSources: ReadonlyMap<string, string>;
	/** `import.meta.env`, as the app's build fills it in. */
	readonly env: Readonly<Record<string, unknown>>;
	readonly outFile: string;
	/** Calls inside the chosen calls whose work and writes the run records, by site. */
	readonly inside?: readonly RunInsideSite[];
};

/**
 * Bundles the code a call runs into one self-contained file, resolving every import as the app's build does, so the
 * confined process runs that file and nothing else, counting its work. Runs in the trusted build process, which
 * already runs Vite.
 */
export async function bundleRunFile(
	context: LinkResolveContext,
	input: RunFileInput,
): Promise<void> {
	const { rolldown } = await import('rolldown');
	const build = await rolldown({
		input: input.entry,
		platform: 'node',
		logLevel: 'silent',
		transform: { define: { 'import.meta.env': JSON.stringify(input.env) } },
		plugins: [
			workCountPlugin(input.virtualSources, input.inside),
			virtualSourcesPlugin(input.virtualSources),
			appResolverPlugin(context),
		],
	});
	try {
		await build.write({ file: input.outFile, format: 'esm', codeSplitting: false });
	} finally {
		await build.close();
	}
}

function virtualSourcesPlugin(sources: ReadonlyMap<string, string>): Plugin {
	return {
		name: 'markless:build-call-sources',
		resolveId: (id) => (sources.has(id) ? id : null),
		load: (id) => sources.get(id) ?? null,
	};
}

// The app's own resolver: aliases, package conditions and file kinds resolve as they do for the page. The bundler's
// own runtime and Node's built-ins are left to the bundler: the app's resolver would count them as page imports.
function appResolverPlugin(context: LinkResolveContext): Plugin {
	return {
		name: 'markless:build-call-resolve',
		async resolveId(source, importer) {
			if (!importer || !isAbsolute(importer) || isNodeBuiltinSpecifier(source)) return null;
			const resolved = await context.resolve(source, importer, { skipSelf: true });
			if (!resolved) return null;
			if (typeof resolved === 'string') return resolved;
			return resolved.external ? null : resolved.id;
		},
	};
}
