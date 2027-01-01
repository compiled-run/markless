// A `.tsui` that calls a sibling's state helper can only be compiled once that
// sibling's module graph interface is supplied, so every caller of the pipeline
// that compiles a module in isolation links its siblings through here first.
import { dirname, isAbsolute, join } from 'pathe';
import {
	compileTsrxModuleLinkArtifact,
	type ModuleGraphInterfaceArtifact,
} from '@markless/compiler';
import { canNameComponent, isMarklessSourceFile } from '@markless/compiler/source-files';
import { learnModuleId, moduleIdFor } from '../module-id.ts';
import { isRelativeImport as isRelative, pathname } from '../virtual-ids.ts';

// Resolves one of a module's own import specifiers, normally the build's
// `this.resolve`. `undefined` means "not ours" and the specifier is imported
// by Node instead.
export type DelegateSpecifierResolve = (
	specifier: string,
	importer: string,
) => Promise<string | undefined>;

/** A file's own text, read by the build; undefined when there is no such file. */
export type SourceText = (file: string) => Promise<string | undefined>;

export const requiredText = async (textOf: SourceText, file: string): Promise<string> => {
	const text = await textOf(file);
	if (text === undefined) throw new Error(`${file} does not exist`);
	return text;
};

export type LinkedModuleInterfaces = {
	interfaceFor(
		file: string,
		root: string | undefined,
		textOf: SourceText,
	): Promise<ModuleGraphInterfaceArtifact>;
	importedInterfacesFor(
		file: string,
		source: string,
		resolve: DelegateSpecifierResolve,
		root: string | undefined,
		textOf: SourceText,
	): Promise<Record<string, ModuleGraphInterfaceArtifact>>;
	clear(): void;
};

export function createLinkedModuleInterfaces(): LinkedModuleInterfaces {
	let interfaces = new Map<string, Promise<ModuleGraphInterfaceArtifact>>();

	function interfaceFor(file: string, root: string | undefined, textOf: SourceText) {
		const sourceFile = pathname(file);
		const known = interfaces.get(sourceFile);
		if (known) return known;
		const started = requiredText(textOf, sourceFile).then(
			async (source) => {
				await learnModuleId(sourceFile, root, textOf);
				const linked = await compileTsrxModuleLinkArtifact({
					filename: sourceFile,
					moduleId: moduleIdFor(sourceFile, root),
					source,
				});
				return linked.moduleGraphInterface;
			},
		);
		interfaces.set(sourceFile, started);
		return started;
	}

	return {
		interfaceFor,
		async importedInterfacesFor(file, source, resolve, root, textOf) {
			await learnModuleId(file, root, textOf);
			const linked = await compileTsrxModuleLinkArtifact({
				filename: file,
				moduleId: moduleIdFor(file, root),
				source,
			});
			return Object.fromEntries(
				(
					await Promise.all(
						linked.moduleImports
							.filter((moduleImport) => canNameComponent(moduleImport.source))
							.map(async (moduleImport) => {
								const imported =
									(await resolve(moduleImport.source, file)) ??
									(isRelative(moduleImport.source)
										? join(dirname(pathname(file)), moduleImport.source)
										: undefined);
								if (!imported || !isAbsolute(pathname(imported))) return null;
								if (!isMarklessSourceFile(pathname(imported))) return null;
								return [
									moduleImport.source,
									await interfaceFor(imported, root, textOf),
								] as const;
							}),
					)
				).filter((entry) => entry !== null),
			);
		},
		clear() {
			interfaces = new Map();
		},
	};
}
