// Executes a source-shipped delegate during `vite build`, where there is no dev
// server module runner to borrow. Node refuses to type-strip under node_modules,
// so such a dependency has no `import()` route at all: it is compiled here
// through the pipeline's own two entry points and evaluated in process against
// Vite's module-runner protocol.
import { isMarklessSourceFile } from '@markless/compiler/source-files';
import { dirname, isAbsolute, join } from 'pathe';
import { moduleRunnerTransform } from 'vite';
import {
	ESModulesEvaluator,
	createNodeImportMeta,
	ssrDynamicImportKey,
	ssrExportAllKey,
	ssrExportNameKey,
	ssrImportKey,
	ssrImportMetaKey,
	ssrModuleExportsKey,
	type ModuleRunnerContext,
} from 'vite/module-runner';
import { fileUrlFor } from '../file-url.ts';
import {
	marklessVirtualModuleSourceFile,
	stripEmittedTypes,
	transformTsrxModule,
} from '../transform.ts';
import { learnModuleId, moduleIdFor } from '../module-id.ts';
import {
	isSharedInlineSourcesModuleId,
	sharedInlineSourcesModuleSource,
} from '../shared-inline-sources.ts';
import { isRelativeImport as isRelative, normalizeVirtualId, pathname } from '../virtual-ids.ts';
import {
	createLinkedModuleInterfaces,
	requiredText,
	type DelegateSpecifierResolve,
	type SourceText,
} from './linked-interfaces.ts';

// Every extension whose file is authored source rather than runnable JavaScript.
const isSourceModule = (file: string) => /\.(?:m|c)?tsx?$/.test(file) || isMarklessSourceFile(file);

export type { DelegateSpecifierResolve };

export type BuildDelegateLoader = {
	load(
		source: string,
		resolve: DelegateSpecifierResolve,
		root: string | undefined,
		textOf: SourceText,
	): Promise<unknown>;
	clear(): void;
};

// file:///D:/a/x.ts names D:/a/x.ts; keeping the slash before the drive makes Vite serve it as a root-relative URL.
export function fileUrlModuleId(url: string | undefined): string | undefined {
	if (!url?.startsWith('file://')) return undefined;
	const path = decodeURIComponent(url.slice('file://'.length));
	return /^\/[A-Za-z]:\//.test(path) ? path.slice(1) : path;
}

// Apps depend on @markless/core alone, so the render catalog generated code
// imports is answered from the bundler's own dependency on @markless/web.
export function marklessRuntimeSpecifierId(specifier: string): string | undefined {
	return specifier.startsWith('@markless/web/fns/') ||
		specifier.startsWith('@markless/web/inline/')
		? fileUrlModuleId(import.meta.resolve?.(specifier))
		: undefined;
}

export function createBuildDelegateLoader(): BuildDelegateLoader {
	const evaluator = new ESModulesEvaluator();
	// Compiling one `.tsui` mints the sibling modules its code imports; they have
	// no file behind them, so their code is kept here rather than read back.
	let virtualSources = new Map<string, string>();
	let graph = new Map<string, Promise<Record<string, unknown>>>();
	const linkedInterfaces = createLinkedModuleInterfaces();

	async function resolvedSource(
		specifier: string,
		importer: string,
		resolve: DelegateSpecifierResolve,
	) {
		return (
			(await resolve(specifier, importer)) ??
			(isRelative(specifier) ? join(dirname(pathname(importer)), specifier) : undefined)
		);
	}

	async function moduleCode(
		id: string,
		resolve: DelegateSpecifierResolve,
		root: string | undefined,
		textOf: SourceText,
	): Promise<string> {
		const virtual = virtualSources.get(normalizeVirtualId(id));
		if (virtual !== undefined) return virtual;
		const sharedInlineSources = await sharedInlineSourcesModuleSource(normalizeVirtualId(id));
		if (sharedInlineSources !== null) return sharedInlineSources;
		const file = pathname(id);
		const source = await requiredText(textOf, file);
		if (!isMarklessSourceFile(file)) return await stripEmittedTypes(source, file);
		const importedModuleInterfaces = await linkedInterfaces.importedInterfacesFor(
			file,
			source,
			resolve,
			root,
			textOf,
		);
		await learnModuleId(file, root, textOf);
		const transformed = await transformTsrxModule({
			filename: file,
			moduleId: moduleIdFor(file, root),
			source,
			environment: 'server',
			importedModuleInterfaces,
		});
		for (const module of transformed.virtualModules) {
			// A stylesheet is CSS, not a module this process can evaluate, and render data carries it.
			virtualSources.set(
				normalizeVirtualId(module.id),
				module.type === 'style' ? '' : module.source,
			);
		}
		return transformed.code;
	}

	async function importSpecifier(
		specifier: string,
		importer: string,
		resolve: DelegateSpecifierResolve,
		root: string | undefined,
		textOf: SourceText,
	): Promise<unknown> {
		const virtualId = normalizeVirtualId(specifier);
		if (isSharedInlineSourcesModuleId(virtualId)) return await load(virtualId, resolve, root, textOf);
		const virtualOwner = marklessVirtualModuleSourceFile(virtualId, root);
		if (virtualOwner) {
			// A sibling minted by a module this loader has not compiled yet: compile
			// the owner first, which is what registers the sibling's code.
			if (!virtualSources.has(virtualId)) await load(virtualOwner, resolve, root, textOf);
			return await load(virtualId, resolve, root, textOf);
		}
		const runtimeId = marklessRuntimeSpecifierId(specifier);
		const resolved = runtimeId ?? (await resolvedSource(specifier, importer, resolve));
		if (resolved === undefined) return await import(specifier);
		if (!isAbsolute(pathname(resolved))) return await import(resolved);
		return isSourceModule(pathname(resolved))
			? await load(resolved, resolve, root, textOf)
			: await import(fileUrlFor(pathname(resolved)));
	}

	async function evaluate(
		id: string,
		resolve: DelegateSpecifierResolve,
		root: string | undefined,
		textOf: SourceText,
	): Promise<Record<string, unknown>> {
		const code = await moduleCode(id, resolve, root, textOf);
		const file = pathname(id);
		const transformed = await moduleRunnerTransform(code, null, file, code);
		const exports: Record<string, unknown> = Object.create(null);
		Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
		const request = (dep: string) => importSpecifier(dep, file, resolve, root, textOf);
		const context: ModuleRunnerContext = {
			[ssrModuleExportsKey]: exports,
			[ssrImportKey]: request,
			[ssrDynamicImportKey]: (dep: string) => request(String(dep)),
			[ssrExportAllKey]: (module: unknown) => exportAll(exports, module),
			[ssrExportNameKey]: (name: string, getter: () => unknown) =>
				Object.defineProperty(exports, name, {
					enumerable: true,
					configurable: true,
					get: getter,
				}),
			[ssrImportMetaKey]: createNodeImportMeta(file),
		};
		await evaluator.runInlinedModule(context, transformed?.code ?? code);
		return exports;
	}

	function load(
		id: string,
		resolve: DelegateSpecifierResolve,
		root: string | undefined,
		textOf: SourceText,
	) {
		const running = graph.get(id);
		if (running) return running;
		const started = evaluate(id, resolve, root, textOf);
		graph.set(id, started);
		return started;
	}

	return {
		load,
		clear() {
			graph = new Map();
			virtualSources = new Map();
			linkedInterfaces.clear();
		},
	};
}

function exportAll(exports: Record<string, unknown>, module: unknown): void {
	if (exports === module || module === null || typeof module !== 'object') return;
	for (const key in module) {
		if (key === 'default' || key === '__esModule' || key in exports) continue;
		Object.defineProperty(exports, key, {
			enumerable: true,
			configurable: true,
			get: () => (module as Record<string, unknown>)[key],
		});
	}
}
