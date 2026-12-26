import type {
	ModuleGraphInterfaceArtifact,
	ModuleGraphInterfaceLinkedComponent,
	SemanticComponentEdge,
} from '../../artifacts.ts';
import { memberTagPropertyPath, memberTagRootName } from '../../ast/tsrx.ts';

type ComponentImport = Pick<SemanticComponentEdge, 'importKind' | 'importedName'>;

export function componentExportPath(localTarget: string, imported: ComponentImport): string[] {
	return [
		...(imported.importKind === 'namespace'
			? []
			: imported.importKind === 'default'
				? ['default']
				: [imported.importedName ?? memberTagRootName(localTarget)]),
		...memberTagPropertyPath(localTarget),
	];
}

export function linkedComponentTarget(
	localTarget: string,
	imported: ComponentImport,
	moduleInterface: ModuleGraphInterfaceArtifact | undefined,
): ModuleGraphInterfaceLinkedComponent | undefined {
	const exportPath = componentExportPath(localTarget, imported);
	return moduleInterface?.linkedComponents?.find(
		(candidate) =>
			candidate.exportPath.length === exportPath.length &&
			candidate.exportPath.every((part, index) => part === exportPath[index]),
	);
}

type InterfaceComponent = ModuleGraphInterfaceArtifact['render']['components'][number];

export function componentExportedAs(
	moduleInterface: ModuleGraphInterfaceArtifact,
	exportName: string,
): InterfaceComponent | undefined {
	return moduleInterface.render.components.find(
		(component) =>
			component.exportName === exportName || component.otherExportNames?.includes(exportName),
	);
}

/** The import that names a component as every later pass looks it up: by the first name its module exports it under. */
export function componentImport(
	component: InterfaceComponent,
): { readonly importKind: 'default' | 'named'; readonly importedName?: string } {
	return component.exportName === 'default'
		? { importKind: 'default' }
		: { importKind: 'named', importedName: component.exportName };
}

/** The imported module's component an edge renders, found through the edge's import binding rather than its local tag name. */
export function importedEdgeComponent(
	edge: Pick<SemanticComponentEdge, 'childComponentName' | 'importKind' | 'importedName'>,
	moduleInterface: ModuleGraphInterfaceArtifact | undefined,
): ModuleGraphInterfaceArtifact['render']['components'][number] | undefined {
	const exportPath = componentExportPath(edge.childComponentName, edge);
	// A linked namespace edge already names the component it resolved to.
	return moduleInterface?.render.components.find((component) =>
		exportPath.length === 1
			? component.exportName === exportPath[0]
			: component.componentName === edge.childComponentName,
	);
}
