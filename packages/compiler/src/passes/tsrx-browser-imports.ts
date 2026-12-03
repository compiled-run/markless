import type { ModuleGraphInterfaceArtifact, SemanticModuleImport } from '../artifacts.ts';
import type { CompilerDiagnostic } from '../diagnostics.ts';
import { resolveSpecifier } from './foreign-scope.ts';

export const TSRX_EXPORT_NOT_IN_BROWSER_CODE = 'MARKLESS_TSRX_EXPORT_NOT_IN_BROWSER' as const;

const TSRX_SPECIFIER = /\.tsrx$/;

/**
 * The name an import takes from a .tsrx file whose browser build does not carry it: anything but a
 * component, a shared() definition or a re-export. Null when it is carried, or when nothing is known.
 */
export function tsrxExportMissingInBrowser(
	moduleImport: SemanticModuleImport,
	interfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): string | null {
	if (!interfaces || moduleImport.typeOnly === true || moduleImport.kind === 'namespace') return null;
	if (!TSRX_SPECIFIER.test(moduleImport.source)) return null;
	const moduleInterface = interfaces[moduleImport.source];
	if (!moduleInterface) return null;
	const name =
		moduleImport.kind === 'default' ? 'default' : (moduleImport.importedName ?? moduleImport.localName);
	const carried = carriedInBrowser(moduleInterface, name, Object.values(interfaces), new Set());
	return carried === false ? name : null;
}

// True when the browser build carries `name`, false when it does not, null when a re-export leads somewhere unknown.
function carriedInBrowser(
	moduleInterface: ModuleGraphInterfaceArtifact,
	name: string,
	known: ReadonlyArray<ModuleGraphInterfaceArtifact>,
	seen: Set<ModuleGraphInterfaceArtifact>,
): boolean | null {
	if (seen.has(moduleInterface)) return null;
	seen.add(moduleInterface);
	if (
		moduleInterface.render.components.some((component) => component.exportName === name) ||
		(moduleInterface.sharedDefinitions ?? []).some((definition) => definition.exportName === name) ||
		(moduleInterface.reexports ?? []).some((reexport) => reexport.exportName === name)
	)
		return true;
	let unknown = false;
	for (const reexport of moduleInterface.reexports ?? []) {
		if (reexport.exportName !== '*') continue;
		const target = reexportTarget(moduleInterface, reexport.source, known);
		const answer = target ? carriedInBrowser(target, name, known, seen) : null;
		if (answer === true) return true;
		if (answer === null) unknown = true;
	}
	return unknown ? null : false;
}

// The interface `export * from source` names, by the path it resolves to from the re-exporting file.
function reexportTarget(
	from: ModuleGraphInterfaceArtifact,
	source: string,
	known: ReadonlyArray<ModuleGraphInterfaceArtifact>,
): ModuleGraphInterfaceArtifact | undefined {
	if (!source.startsWith('.')) return undefined;
	const resolved = resolveSpecifier(source, from.moduleId ?? from.filename);
	return known.find((candidate) => (candidate.moduleId ?? candidate.filename) === resolved);
}

export function tsrxExportNotInBrowserDiagnostic(input: {
	readonly where: string;
	readonly localName: string;
	readonly name: string;
	readonly source: string;
	readonly passId: string;
}): CompilerDiagnostic {
	const { where, localName, name, source } = input;
	return {
		code: TSRX_EXPORT_NOT_IN_BROWSER_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: input.passId,
		artifactKeys: [],
		title: `"${name}" from a .tsrx file is used in browser code`,
		message: `${where} imports "${localName}" from ${source}. A .tsrx file's browser build carries only its components and shared() definitions, so "${name}" is not there and the browser module could not load.`,
		why: 'Markless compiles a .tsrx file into render and resume code for its components; its other exports exist only where the server renders. Browser code that imports one would fail to bundle with a missing export.',
		suggestions: [
			{
				message: `Move "${name}" into a .ts file, for example ${source.replace(TSRX_SPECIFIER, '.ts')}, and import it from there in both files.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${TSRX_EXPORT_NOT_IN_BROWSER_CODE}`,
	};
}
