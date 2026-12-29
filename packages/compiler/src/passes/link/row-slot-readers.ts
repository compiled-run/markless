import type {
	ModuleGraphInterfaceArtifact,
	ProtocolViewPayloadWithArmRecords,
	SemanticComponentEdge,
} from '../../artifacts.ts';
import { drawsRowArms } from '../row-chunk-plan.ts';
import { emptyArmShowsValues, handsRowBack, nestsPartRows, rowsWriteTextRuns } from '../runtime-demand-map.ts';

export type RowSlotReaderComponentsInput = {
	readonly componentEdges: ReadonlyArray<SemanticComponentEdge>;
	readonly protocolView: Pick<ProtocolViewPayloadWithArmRecords, 'keyedRepeats'>;
	readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
};

type RowMintFlag =
	| 'rowSlotReader'
	| 'rowComponentMint'
	| 'rowTemplateMint'
	| 'nestedRepeats'
	| 'nestedPartRows'
	| 'nestedRowCollection'
	| 'rowBranchMint'
	| 'rowArmMint'
	| 'rowHandedMint'
	| 'rowTextRuns'
	| 'emptyArmSlots'
	| 'textBesideRows'
	| 'stateBranch';

/** Components whose tree rebuilds rows through a render-data reader, transitively through imports. */
export function rowSlotReaderComponents(input: RowSlotReaderComponentsInput): ReadonlySet<string> {
	const reading = new Set<string>();
	for (const repeat of input.protocolView.keyedRepeats ?? []) {
		if (!repeat.rowComponent && repeat.rowTemplate?.componentName)
			reading.add(repeat.rowTemplate.componentName);
		if (repeat.enclosingRow?.collection) reading.add(repeat.enclosingRow.collection.componentName);
	}
	return withComposingComponents(reading, input, 'rowSlotReader');
}

/** Components whose tree builds rows that render a component, transitively through imports. */
export function rowComponentMintComponents(
	input: RowSlotReaderComponentsInput,
): ReadonlySet<string> {
	const minting = new Set<string>();
	for (const repeat of input.protocolView.keyedRepeats ?? []) {
		if (!repeat.rowComponent) continue;
		const placing = input.componentEdges.find(
			(edge) => edge.id === repeat.rowComponent?.componentEdgeId,
		);
		// A row drawn whole names its owner, which may place no component at all.
		minting.add(placing?.parentComponentName ?? repeat.rowComponent.componentName);
	}
	return withComposingComponents(minting, input, 'rowComponentMint');
}

/** Components whose tree builds plain template rows, transitively through imports. */
export function rowTemplateMintComponents(
	input: RowSlotReaderComponentsInput,
	componentNames: ReadonlyArray<string>,
	flag:
		| 'rowTemplateMint'
		| 'nestedRepeats'
		| 'nestedPartRows'
		| 'nestedRowCollection'
		| 'rowBranchMint'
		| 'rowArmMint'
		| 'rowTextRuns'
		| 'emptyArmSlots'
		| 'textBesideRows' = 'rowTemplateMint',
): ReadonlySet<string> {
	// A plain row record names no component, so every component of its module may own it.
	const owns = (input.protocolView.keyedRepeats ?? []).some((repeat) =>
		flag === 'nestedRepeats'
			? repeat.enclosingRow !== undefined
			: flag === 'nestedPartRows'
				? nestsPartRows(repeat, input.protocolView.keyedRepeats ?? [])
				: flag === 'nestedRowCollection'
				? repeat.enclosingRow?.collection !== undefined
				: flag === 'rowBranchMint'
				? repeat.rowTemplate?.branchSlots !== undefined
				: flag === 'rowArmMint'
				? drawsRowArms(repeat)
				: flag === 'rowTextRuns'
				? rowsWriteTextRuns(repeat)
				: flag === 'emptyArmSlots'
					? emptyArmShowsValues(repeat)
				: flag === 'textBesideRows'
					? repeat.textBeside !== undefined || repeat.rowStartMark !== undefined || repeat.emptyArm?.afterText === true
					: (repeat.rowTemplate ?? repeat.emptyArm) !== undefined,
	);
	return withComposingComponents(new Set(owns ? componentNames : []), input, flag);
}

export function withComposingComponents(
	reading: Set<string>,
	input: RowSlotReaderComponentsInput,
	flag: RowMintFlag,
): ReadonlySet<string> {
	const importedReads = (edge: SemanticComponentEdge): boolean =>
		input.importedModuleInterfaces?.[edge.importSource!]?.render.components.some(
			(component) =>
				component.componentName === edge.childComponentName && component[flag] === true,
		) === true;
	for (let grew = true; grew;) {
		grew = false;
		for (const edge of input.componentEdges) {
			if (reading.has(edge.parentComponentName)) continue;
			if (
				edge.importSource !== undefined
					? importedReads(edge)
					: reading.has(edge.childComponentName)
			) {
				reading.add(edge.parentComponentName);
				grew = true;
			}
		}
	}
	return reading;
}

export function withRowSlotReaders(
	moduleGraphInterface: ModuleGraphInterfaceArtifact,
	input: RowSlotReaderComponentsInput,
): ModuleGraphInterfaceArtifact {
	const reading = rowSlotReaderComponents(input);
	const minting = rowComponentMintComponents(input);
	const componentNames = moduleGraphInterface.render.components.map(
		(component) => component.componentName,
	);
	const templating = rowTemplateMintComponents(input, componentNames);
	const nesting = rowTemplateMintComponents(input, componentNames, 'nestedRepeats');
	const nestingParts = rowTemplateMintComponents(input, componentNames, 'nestedPartRows');
	const collecting = rowTemplateMintComponents(input, componentNames, 'nestedRowCollection');
	const flipping = rowTemplateMintComponents(input, componentNames, 'rowBranchMint');
	const drawingArms = rowTemplateMintComponents(input, componentNames, 'rowArmMint');
	const handing = withComposingComponents(new Set(input.componentEdges.filter(handsRowBack).map((edge) => edge.parentComponentName)), input, 'rowHandedMint');
	const texting = rowTemplateMintComponents(input, componentNames, 'rowTextRuns');
	const emptyArms = rowTemplateMintComponents(input, componentNames, 'emptyArmSlots');
	const besideText = rowTemplateMintComponents(input, componentNames, 'textBesideRows');
	if (
		reading.size === 0 &&
		minting.size === 0 &&
		templating.size === 0 &&
		nesting.size === 0 &&
		collecting.size === 0 &&
		flipping.size === 0 &&
		texting.size === 0 &&
		emptyArms.size === 0 &&
		besideText.size === 0
	)
		return moduleGraphInterface;
	return {
		...moduleGraphInterface,
		render: {
			...moduleGraphInterface.render,
			components: moduleGraphInterface.render.components.map((component) => ({
				...component,
				...(reading.has(component.componentName) ? { rowSlotReader: true as const } : {}),
				...(minting.has(component.componentName)
					? { rowComponentMint: true as const }
					: {}),
				...(templating.has(component.componentName)
					? { rowTemplateMint: true as const }
					: {}),
				...(nesting.has(component.componentName) ? { nestedRepeats: true as const } : {}),
				...(nestingParts.has(component.componentName)
					? { nestedPartRows: true as const }
					: {}),
				...(drawingArms.has(component.componentName) ? { rowArmMint: true as const } : {}),
				...(handing.has(component.componentName) ? { rowHandedMint: true as const } : {}),
				...(collecting.has(component.componentName)
					? { nestedRowCollection: true as const }
					: {}),
				...(flipping.has(component.componentName) ? { rowBranchMint: true as const } : {}),
				...(texting.has(component.componentName) ? { rowTextRuns: true as const } : {}),
				...(emptyArms.has(component.componentName) ? { emptyArmSlots: true as const } : {}),
				...(besideText.has(component.componentName) ? { textBesideRows: true as const } : {}),
			})),
		},
	};
}

/** Whether any component a module imports carries a row slot reader in its tree. */
export function importedRowSlotReaders(
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): boolean {
	return Object.values(importedModuleInterfaces ?? {}).some((moduleInterface) =>
		moduleInterface.render.components.some((component) => component.rowSlotReader === true),
	);
}

/** Whether any component a module imports builds rows that render a component, in its tree. */
export function importedRowComponentMints(
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): boolean {
	return Object.values(importedModuleInterfaces ?? {}).some((moduleInterface) =>
		moduleInterface.render.components.some((component) => component.rowComponentMint === true),
	);
}

/** Whether any component a module imports builds plain template rows, in its tree. */
export function importedRowTemplateMints(
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): boolean {
	return Object.values(importedModuleInterfaces ?? {}).some((moduleInterface) =>
		moduleInterface.render.components.some((component) => component.rowTemplateMint === true),
	);
}

/** Whether any component a module imports holds a repeat inside another repeat's rows, in its tree. */
export function importedNestedRepeats(
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): boolean {
	return Object.values(importedModuleInterfaces ?? {}).some((moduleInterface) =>
		moduleInterface.render.components.some((component) => component.nestedRepeats === true),
	);
}

/** Whether any component a module imports nests component rows in rows the browser renders whole, in its tree. */
export function importedNestedPartRows(
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): boolean {
	return Object.values(importedModuleInterfaces ?? {}).some((moduleInterface) =>
		moduleInterface.render.components.some((component) => component.nestedPartRows === true),
	);
}

/** Whether any component a module imports holds rows that show a component in an @if page state picks, in its tree. */
export function importedRowArmMints(
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): boolean {
	return Object.values(importedModuleInterfaces ?? {}).some((moduleInterface) =>
		moduleInterface.render.components.some((component) => component.rowArmMint === true),
	);
}

/** Whether any component a module imports holds a row whose callback may refuse what its component has already changed, in its tree. */
export function importedRowHandedMints(
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): boolean {
	return Object.values(importedModuleInterfaces ?? {}).some((moduleInterface) =>
		moduleInterface.render.components.some((component) => component.rowHandedMint === true),
	);
}

/** Whether any component a module imports holds a nested repeat over an expression of its enclosing rows, in its tree. */
export function importedNestedRowCollections(
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): boolean {
	return Object.values(importedModuleInterfaces ?? {}).some((moduleInterface) =>
		moduleInterface.render.components.some((component) => component.nestedRowCollection === true),
	);
}

/** Whether any component a module imports holds rows that flip an @if of their own, in its tree. */
export function importedRowBranchMints(
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): boolean {
	return Object.values(importedModuleInterfaces ?? {}).some((moduleInterface) =>
		moduleInterface.render.components.some((component) => component.rowBranchMint === true),
	);
}

/** Whether any component a module imports holds rows that write text beside other nodes, in its tree. */
export function importedRowTextRuns(
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): boolean {
	return Object.values(importedModuleInterfaces ?? {}).some((moduleInterface) =>
		moduleInterface.render.components.some((component) => component.rowTextRuns === true),
	);
}

/** Whether any component a module imports holds an `@empty` arm showing a live value, in its tree. */
export function importedEmptyArmSlots(
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): boolean {
	return Object.values(importedModuleInterfaces ?? {}).some((moduleInterface) =>
		moduleInterface.render.components.some((component) => component.emptyArmSlots === true),
	);
}

/** Whether any component a module imports holds a list that text follows, in its tree. */
export function importedTextBesideRows(
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): boolean {
	return Object.values(importedModuleInterfaces ?? {}).some((moduleInterface) =>
		moduleInterface.render.components.some((component) => component.textBesideRows === true),
	);
}
