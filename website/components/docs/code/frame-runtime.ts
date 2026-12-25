// The Markless runtime modules compiled code imports, served from the frame's own copy:
// each specifier becomes a small module that re-exports the frame's instance, so the
// result and the frame share one runtime.
import * as core from '@markless/core';
import corePackage from '../../../../packages/core/package.json' with { type: 'json' };
import {
	PROTOCOL_SHARED_INSTANCES_PROPERTY,
	type ProtocolSharedInstances,
} from '../../../../packages/serializer/src/protocol-shared-instances.ts';
import { exportTarget, packageFile } from './package-exports.ts';
import { runtimePackages } from './source-packages.ts';

export { exportTarget };

type Namespace = Record<string, unknown>;
type Loader = () => Promise<Namespace>;

const PACKAGES = '../../../../packages/';
const sources: Record<string, Loader> = {
	...import.meta.glob(['../../../../packages/web/src/**/*.ts', '!**/*.test.ts']),
	...import.meta.glob([
		'../../../../packages/core/src/web/**/*.ts',
		'../../../../packages/core/src/runtime/**/*.ts',
		'!**/*.test.ts',
	]),
} as Record<string, Loader>;

const RUNTIME = '__marklessCodeRuntime';
const RUNTIME_IMPORT = '__marklessCodeRuntimeImport';
const namespaces: Map<string, Namespace> = ((globalThis as Record<string, unknown>)[RUNTIME] ??=
	new Map()) as Map<string, Namespace>;

const packages = runtimePackages(PACKAGES);
const provided = new Map<string, Namespace>();

/** Serves `namespace` as runtime module `specifier`, for a feature chunk that brings its own copy. */
export function provideRuntimeModule(specifier: string, namespace: Namespace): void {
	provided.set(specifier, namespace);
}

function loaderFor(specifier: string): Loader | undefined {
	const given = provided.get(specifier);
	if (given) return () => Promise.resolve(given);
	// The frame imports this package statically, so an import() of it would load nothing more.
	if (specifier === corePackage.name) return () => Promise.resolve(core as Namespace);
	const file = packageFile(packages, specifier);
	return file ? sources[file] : undefined;
}

/** The frame's live shared() instances, which last until the frame's document would be loaded again. */
export function sharedInstances(): ProtocolSharedInstances | undefined {
	return (document as unknown as Record<string, ProtocolSharedInstances | undefined>)[PROTOCOL_SHARED_INSTANCES_PROPERTY];
}

/** Starts every shared() value again, as loading the document again does: a run, Run again, a typed address. */
export function forgetSharedInstances(): void {
	delete (document as unknown as Record<string, unknown>)[PROTOCOL_SHARED_INSTANCES_PROPERTY];
}

const shims = new Map<string, Promise<string>>();
let adapt = (namespace: Namespace): Namespace => namespace;

/** Lets the frame stand in for runtime exports compiled code calls, before any shim is made. */
export function adaptRuntimeModules(adapter: (namespace: Namespace) => Namespace): void {
	adapt = adapter;
}

/** A URL re-exporting the frame's copy of runtime module `specifier`, or undefined when it is not one. */
export function runtimeModuleUrl(
	specifier: string,
	url: (code: string) => string,
): Promise<string> | undefined {
	const known = shims.get(specifier);
	if (known) return known;
	const loader = loaderFor(specifier);
	if (!loader) return undefined;
	const shim = loader().then((loaded) => {
		const namespace = adapt(loaded);
		namespaces.set(specifier, namespace);
		const names = Object.keys(namespace).filter((name) => name !== 'default');
		return url(
			[
				`const m = globalThis.${RUNTIME}.get(${JSON.stringify(specifier)});`,
				names.length > 0 ? `export const { ${names.join(', ')} } = m;` : '',
				'default' in namespace ? 'export default m.default;' : '',
			].join('\n'),
		);
	});
	shims.set(specifier, shim);
	return shim;
}

/**
 * An `import()` of runtime module `specifier` that outlives the run that linked it, or undefined
 * when it is not one. Compiled code caches such imports in page globals (`??=`), which a later
 * run reads after the run that set them is gone.
 */
export function runtimeImportCall(specifier: string | undefined): string | undefined {
	if (specifier === undefined || !loaderFor(specifier)) return undefined;
	return `globalThis.${RUNTIME_IMPORT}(${JSON.stringify(specifier)})`;
}

/** Answers `runtimeImportCall` expressions, with shim URLs `url` makes and never revokes. */
export function installRuntimeImport(url: (code: string) => string): void {
	(globalThis as Record<string, unknown>)[RUNTIME_IMPORT] = async (specifier: string) => {
		// Vite 8.3 wraps import() in a non-async preload arrow, so its argument must not await.
		const moduleUrl = (await runtimeModuleUrl(specifier, url))!;
		return import(/* @vite-ignore */ moduleUrl);
	};
}
