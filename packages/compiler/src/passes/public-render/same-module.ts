import { parseModule, type Program } from '../../js-ast.ts';
import type { PublicRenderModuleInput } from '../../artifacts.ts';
import { servedSnapshotsExpression } from './served-reads.ts';
import { componentMarkupRoot } from './component-markup-root.ts';
import { collectSsrAsyncRunners } from './html.ts';
import { renderBodyLines } from './render-body.ts';
import {
	carriedSharedSeedSources,
	ssrAsyncRegistryLines,
	widgetPlaceLines,
	ssrSeedForwardBlockLines,
	type SsrDataLines,
} from './ssr-module.ts';
import {
	componentSharedSeeds,
	sharedSeedConsumeLine,
	sharedInstanceValuesConsumeLine,
	sharedInstanceValuesOpenLine,
	sharedSeedMarkerLine,
	sharedSeedPassLines,
	widgetRootDefinitionIds,
	elementHandleMarkerLine,
	componentBoundElementHandles,
	widgetFallbackDefinitionIds,
	widgetFallbacksOutputField,
	widgetCarriesMarkerLine,
	widgetRootMarkerLine,
} from './shared-seed-pass.ts';
import {
	componentOwnedStateNodes,
	selectedStateNodeArguments,
	componentPropNames,
	destructureProps,
	stateEntries,
	hasPropDependentComputed,
	sameModuleComponentMap,
	type ComponentReference,
	ssrComposedPayloadView,
} from './shared.ts';
import { componentPlace } from './authored-place.ts';
import { componentSeedCellIndexes } from './derive-set.ts';
import { ssrComposeStateExpression } from './prop-cell-seed.ts';
import { rowValueChildren } from './row-values.ts';
import { staticRowsComposition } from './static-rows.ts';

// A boundary case runs its runner through the registry only when the boundary has one.
function settlesAsyncBoundary(input: PublicRenderModuleInput, componentName: string): boolean {
	const runners = collectSsrAsyncRunners(input);
	return input.renderData.chunks.some(
		(chunk) =>
			chunk.componentName === componentName &&
			chunk.slots.some((slot) => slot.kind === 'async' && runners.has(slot.boundaryId)),
	);
}

export function ssrComponentFunctionName(componentName: string): string {
	return `marklessRenderSsr${componentName}`;
}

// Every component this module can server-render on its own: each same-module
// component other than the root that declares markup of its own. A composing
// page reaches one of these by the name it is exported under, so they emit
// whether or not this module composes them itself.
//
// Markup, not an element: a body that is only a branch over two other components
// renders one of them and has no tag of its own. The module root is picked more
// strictly - a page still needs an element to be the container - so these two
// questions read different roots on purpose.
export function sameModuleSsrComponentNames(
	input: PublicRenderModuleInput,
	ast: Program,
	rootComponentName: string,
): ReadonlyArray<string> {
	const componentMap = sameModuleComponentMap(ast);
	return input.semanticGraph.components.flatMap((component) => {
		if (component.name === rootComponentName) return [];
		const node = componentMap.get(component.name);
		return node && componentMarkupRoot(node) ? [component.name] : [];
	});
}

// A same-module edge that names this module's own root composes the root as its
// own child. The child surface is the root's own render function, so how deep it
// unrolls is decided by the render call that re-enters it, never at build time.
export function selfComposedSsrBindingLines(
	references: ReadonlyArray<ComponentReference>,
	rootComponentName: string,
	rootFunctionName: string,
): string[] {
	return references.flatMap((reference) =>
		!reference.importSource && reference.componentName === rootComponentName
			? [`const ${reference.localName} = { renderSsr: ${rootFunctionName} };`]
			: [],
	);
}

export function emitSameModuleSsrComponents(
	input: PublicRenderModuleInput,
	references: ReadonlyArray<ComponentReference>,
	rootComponentName: string,
	componentDataLines: (componentName: string) => SsrDataLines,
): string[] {
	const remapsGraphProps = hasPropDependentComputed(input);
	const ast = parseModule(input.source.source, input.source.filename);
	const componentMap = sameModuleComponentMap(ast);
	const localNames = new Map(
		references.flatMap((reference) =>
			reference.importSource ? [] : [[reference.componentName, reference.localName] as const],
		),
	);
	return sameModuleSsrComponentNames(input, ast, rootComponentName).flatMap((componentName) => {
		const component = componentMap.get(componentName);
		const root = component ? componentMarkupRoot(component) : null;
		if (!component || !root) return [];
		const rootInfo = {
			component,
			componentName,
			root,
			propNames: componentPropNames(component),
		};
		const functionName = ssrComponentFunctionName(componentName);
		const owned = componentOwnedStateNodes(input, componentName, rootComponentName);
		const valuesName = `marklessSsrStateValues${componentName}`;
		const localName = localNames.get(componentName);
		const dataLines = componentDataLines(componentName);
		const payloadStateExpression = `marklessSelectStateNodes(marklessCloneState(payloadState), ${selectedStateNodeArguments(owned)})`;
		const lines = [
			`const ${valuesName} = new Map([`,
			stateEntries(input, componentSeedCellIndexes(input, componentName, owned)).join(',\n'),
			']);',
			localName ? `const ${localName} = { renderSsr: ${functionName} };` : null,
			`async function ${functionName}(marklessSsrProps = {}, marklessSsrRenderContext) {`,
			destructureProps(
				rootInfo.propNames,
				rootInfo.component,
				input.source.source,
				input.source.filename,
				input.semanticGraph.callbackTests?.[rootInfo.componentName],
			),
			...sharedSeedPassLines(
				componentSharedSeeds(input, componentName),
				valuesName,
				ssrSeedForwardBlockLines(
					input,
					rootInfo,
					valuesName,
					payloadStateExpression,
					dataLines.seedForward,
					dataLines.bodySharedComputed,
				),
				carriedSharedSeedSources(input),
			),
			`	const marklessSsrPayloadState = ${payloadStateExpression};`,
			`	const marklessSsrRenderStateValues = new Map(${valuesName});`,
			sharedSeedConsumeLine(input, componentName, 'marklessSsrRenderStateValues'),
			sharedInstanceValuesConsumeLine(
				input,
				componentName,
				'marklessSsrRenderStateValues',
				'marklessSsrPayloadState',
			),
			sharedInstanceValuesOpenLine(input, componentName),
			...dataLines.carriedSeed,
			...renderBodyLines(
				input,
				rootInfo,
				'marklessStateValue',
				'marklessSsrRenderStateValues',
				'marklessSsrPayloadState',
				[
					'const marklessSsrChildren = [];',
					'const marklessSsrBranches = [];',
					'const marklessSsrAsyncSnapshots = [];',
					...widgetPlaceLines(input, componentName),
					...(settlesAsyncBoundary(input, componentName) ? ssrAsyncRegistryLines(input) : []),
					...dataLines.render,
				],
				dataLines.bodySharedComputed,
			),
			...dataLines.serveComputed,
			'	const marklessSsrHtml = marklessSsrRendered.html;',
			`	const marklessSsrComposition = ${staticRowsComposition(input, componentName, `marklessSsrComposeView(marklessSsrRendered.structure, ${ssrComposedPayloadView(input, componentName)}, ${rowValueChildren(input, componentName)}, marklessSsrAsyncSnapshots, marklessSsrIdPrefix)`)};`,
			`	const marklessSsrState = ${ssrComposeStateExpression(input, rootInfo.component, componentName)};`,
			`	return { html: marklessSsrHtml, state: marklessSsrAttachSnapshots(marklessSsrState, ${servedSnapshotsExpression(input, componentName, 'marklessSsrAsyncSnapshots')}), view: { ...marklessSsrComposition.view, branches: marklessSsrMergeBranches(marklessSsrComposition.view.branches, marklessSsrBranches) }, elementCount: marklessSsrComposition.elementCount, propEvents: [], externalSymbolIds: marklessSsrHandedDown(marklessSsrComposition.externalSymbolIds, marklessSsrProps), structure: marklessSsrRendered.structure, structureTokens: marklessSsrRendered.structureTokens${widgetFallbacksOutputField(input, componentName)}${remapsGraphProps ? ', m(graphProps, instancePath) { marklessSsrRemapGraphOutput(this, graphProps, instancePath); }' : ''} };`,
			'}',
			sharedSeedMarkerLine(
				componentSharedSeeds(input, componentName),
				functionName,
				dataLines.seedForward,
			),
			widgetRootMarkerLine(
				widgetRootDefinitionIds(input, componentName),
				functionName,
				dataLines.composedRootSurfaceArgs,
			),
			widgetCarriesMarkerLine(widgetFallbackDefinitionIds(input, componentName), functionName),
			elementHandleMarkerLine(
				componentBoundElementHandles(input, componentName),
				functionName,
				dataLines.importedChildSurfaceArgs,
			),
		].filter((line): line is string => line !== null && line !== '');
		return [componentPlace(input, component, lines.join('\n'))];
	});
}
