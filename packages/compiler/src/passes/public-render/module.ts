import { jsonSourceWithNonFiniteNumbers } from '@markless/serializer';
import { parseModule } from '../../js-ast.ts';
import {
	renderAddressedHostNodeIds,
	withInertHostsFolded,
} from '../../artifact-helpers/addressed-hosts.ts';
import type { PublicRenderModuleArtifact, PublicRenderModuleInput } from '../../artifacts.ts';
import type { AnyNode } from '../../ast/nodes.ts';
import { browserChunk, servedChunk } from '../browser-markup.ts';
import { collectServedRenderData } from './browser-rendered.ts';
import { collectPublicRenderComponentDefinitions } from './component-definitions.ts';
import { collectSsrDeriveSetDiagnostics } from './derive-set.ts';
import { emitDirectPublicRenderModule } from './direct-module.ts';
import { emitPublicSsrRenderModule } from './ssr-module.ts';
import { selectPublicRenderRoot } from './plan.ts';
import { collectSeedChildrenDiagnostics } from './seed-children-diagnostics.ts';
import { collectPlainExports } from './plain-exports.ts';
import { hasExecutableBodyStatements, sharedInstanceLocalNames } from './render-body.ts';
import { sameModuleSsrComponentNames, ssrComponentFunctionName } from './same-module.ts';
import { componentPropNames, isFragmentNode, moduleScopeDeclarations } from './shared.ts';
import { componentValueReads, moduleComponentNames } from '../semantic-graph/component-values.ts';
import { moduleSemantics } from '../semantic-graph/shared-ast.ts';
import { TYPE_STRIP_PARAMETER_PROPERTY_CODE } from '../semantic-graph/parameter-properties.ts';

export { firstComponentRoot, planPublicRender, selectPublicRenderRoot } from './plan.ts';
export { emitPublicSsrRenderModule } from './ssr-module.ts';
export type { PublicRenderRoot } from './types.ts';

// Emits the optional direct-DOM module used by public render() after the plan proves
// the component shape can run through this specialized path.
export function emitPublicRenderModule(input: PublicRenderModuleInput): PublicRenderModuleArtifact {
	const ast = parseModule(input.source.source, input.source.filename) as unknown as AnyNode;
	if (
		input.publicRenderPlan.diagnostics.some((diagnostic) => diagnostic.severity === 'error') ||
		input.semanticGraph.diagnostics.some(
			(item) =>
				item.code === 'MARKLESS_EVENT_SPREAD_UNSUPPORTED' ||
				item.code === TYPE_STRIP_PARAMETER_PROPERTY_CODE,
		)
	) {
		return {
			passId: 'public-render-module',
			renderDataModuleSource: '',
			moduleSource: '',
			rootExportName: null,
			ssrModuleSource: '',
			ssrExportName: null,
			ssrComponentExports: [],
			componentDefinitions: [],
			diagnostics: input.publicRenderPlan.diagnostics,
		};
	}
	const rootSelection = selectPublicRenderRoot(ast, input.source.scriptRenderedExports);
	const rootComponentName = rootSelection?.componentName;
	const componentCount = input.semanticGraph.components.length;
	const root = rootSelection
		? {
				component: rootSelection.component,
				componentName: rootSelection.componentName,
				root: rootSelection.root,
				propNames: componentPropNames(rootSelection.component),
				moduleAst: ast,
			}
		: null;
	// Fragment roots use the standard CSR module (root = document fragment;
	// the web render() entry adopts the mount target as container root per the
	// ratified D3 decision). The direct module keeps its single-element shape.
	const isFragmentRoot = !!root && isFragmentNode(root.root);
	const canUseDirectCsrModule =
		!!root &&
		!isFragmentRoot &&
		!hasExecutableBodyStatements(
			root.component,
			root.root,
			input.source.source,
			sharedInstanceLocalNames(input.semanticGraph, root.componentName),
		) &&
		root.propNames.length === 0 &&
		input.semanticGraph.componentEdges.length === 0 &&
		input.publicRenderPlan.styleScopes.length === 0 &&
		// The direct module has no async boundary handling; boundary-bearing
		// shapes take the standard runtime module.
		input.renderData.boundaries.length === 0;
	const moduleSource = canUseDirectCsrModule
		? emitDirectPublicRenderModule({
				rootSelection,
				componentCount,
				publicRenderPlan: input.publicRenderPlan,
				renderData: input.renderData,
				protocolState: input.protocolState,
				protocolView: input.protocolView,
				symbolResolver: input.symbolResolver,
			})
		: '';
	const ssrModuleSource = root ? emitPublicSsrRenderModule(input, root) : '';
	const componentDefinitions = root ? collectPublicRenderComponentDefinitions(input, root) : [];
	// Every component this module server-renders is published under the name it
	// is exported as, its root included. A composing page names the component it
	// imported — a namespace member tag (<gallery.Gallery />) names it as surely
	// as a named import does — so a single-component module that withheld its
	// entry left that name unanswerable and the composed child fell through to
	// whatever the module's default happened to be.
	const sameModuleSsrComponents =
		root && ssrModuleSource ? sameModuleSsrComponentNames(input, ast, root.componentName) : [];
	const ssrComponentExports =
		root && ssrModuleSource
			? ssrComponentEntries(input, new Set([root.componentName, ...sameModuleSsrComponents]), root.componentName)
			: [];
	const plainExports = collectPlainExports(input);
	return {
		passId: 'public-render-module',
		renderDataModuleSource: root ? renderDataSource(input, servedChunk) : '',
		...(root && input.renderData.chunks.some((chunk) => chunk.noscriptContents)
			? { browserRenderDataModuleSource: renderDataSource(input, browserChunk) }
			: {}),
		moduleSource,
		rootExportName: moduleSource ? (rootComponentName ?? null) : null,
		ssrModuleSource,
		ssrExportName: ssrModuleSource ? 'marklessRenderSsr' : null,
		ssrComponentExports,
		componentDefinitions,
		...(root ? { servedRenderData: collectServedRenderData(input, root.componentName) } : {}),
		...(plainExports ? { plainExports } : {}),
		diagnostics: [
			...input.publicRenderPlan.diagnostics,
			...(ssrModuleSource ? collectSsrDeriveSetDiagnostics(input) : []),
			...collectSeedChildrenDiagnostics(input),
		],
	};
}

type RenderChunk = PublicRenderModuleInput['renderData']['chunks'][number];

function renderDataSource(
	input: PublicRenderModuleInput,
	chunk: (chunk: RenderChunk) => RenderChunk,
): string {
	const renderData = { ...input.renderData, chunks: input.renderData.chunks.map(chunk) };
	return `export const marklessRenderData = ${jsonSourceWithNonFiniteNumbers(withInertHostsFolded(renderData, renderAddressedHostNodeIds(input))) ?? 'undefined'};`;
}

function ssrComponentEntries(
	input: PublicRenderModuleInput,
	served: ReadonlySet<string>,
	rootName: string,
): NonNullable<PublicRenderModuleArtifact['ssrComponentExports']> {
	const { source, filename } = input.source;
	const module = moduleSemantics(source, filename);
	const names = moduleComponentNames(module);
	const reads = componentValueReads(
		module,
		names,
		new Set(moduleScopeDeclarations(source, filename).flatMap((declaration) => declaration.names)),
	);
	return input.semanticGraph.components.flatMap((component) => {
		if (!served.has(component.name)) return [];
		const ssrFunctionName =
			component.name === rootName ? 'marklessRenderSsr' : ssrComponentFunctionName(component.name);
		const exported = [component.exportName, ...(component.otherExportNames ?? [])].filter(
			(name): name is string => !!name && name !== 'default',
		);
		const kept = [...names].flatMap(([name, target]) =>
			target === component.name &&
			!exported.includes(name) &&
			(reads.inModuleCode.has(name) || reads.inComponents.has(name))
				? [name]
				: [],
		);
		return [
			...exported.map((exportName) => ({
				exportName,
				ssrFunctionName,
				...(reads.inModuleCode.has(exportName) ? { asValue: 'exported' as const } : {}),
			})),
			...kept.map((exportName) => ({ exportName, ssrFunctionName, asValue: 'private' as const })),
		];
	});
}
