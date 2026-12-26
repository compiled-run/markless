// The build and the editor decide MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER for an @if in an @try here, so they agree.
import type { SemanticGraphArtifact, SourceSpan, SymbolModulesDiagnostic } from '../artifacts.ts';
import { graphBindingMap } from '../artifact-helpers/graph-paths.ts';
import { branchSiteTestRead } from './symbol-resolver.ts';

type BranchSite = SemanticGraphArtifact['branchSites'][number];
type MarkupChunks = SemanticGraphArtifact['markup']['chunks'];

export const BRANCH_ARM_RENDERS_IN_BROWSER_CODE = 'MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER' as const;

/** The components an arm's own markup renders, in the order it writes them. */
export function armComponentNames(
	armChunkIds: ReadonlyArray<string>,
	chunks: MarkupChunks,
): string[] {
	return armChunkIds.flatMap((chunkId) =>
		(chunks.find((chunk) => chunk.id === chunkId)?.slots ?? []).flatMap((slot) =>
			slot.kind === 'child-component' ? [slot.childComponentName] : [],
		),
	);
}

export function branchArmChunkIds(site: BranchSite, chunks: MarkupChunks): ReadonlyArray<string> {
	for (const chunk of chunks)
		for (const slot of chunk.slots)
			if (slot.kind === 'branch' && slot.branchSiteId === site.id) return slot.armTemplateIds;
	return Array.from({ length: site.armCount }, (_, index) => `branch:${site.id}:arm:${index}`);
}

/** The warning for an @if or @switch in an @try whose content holds a component and whose test can change, from one file's analysis. */
export function boundaryArmRendersInBrowserDiagnostic(
	site: BranchSite,
	semanticGraph: SemanticGraphArtifact,
	symbolId?: string,
): SymbolModulesDiagnostic | undefined {
	if (!site.asyncBoundaryId || site.keyedRepeatId) return undefined;
	const chunks = semanticGraph.markup.chunks;
	const names = armComponentNames(branchArmChunkIds(site, chunks), chunks);
	if (names.length === 0 || !branchSiteTestRead(site, semanticGraph)) return undefined;
	if (armsNeedTheTestedValue(site, semanticGraph)) return undefined;
	return branchArmRendersInBrowserDiagnostic({
		kind: site.kind,
		testSource: site.testSource,
		shown: [...new Set(names)].map((name) => `<${name}>`),
		span: site.keywordSpan,
		...(symbolId ? { symbolId } : {}),
	});
}

/**
 * True when the only content that runs components is the arm shown while the tested
 * value exists, and every one of those components reads it: they cannot be rendered
 * without the value, and the value coming back is a new one, so nothing is lost.
 */
export function armsNeedTheTestedValue(
	site: BranchSite,
	semanticGraph: SemanticGraphArtifact,
): boolean {
	const presence = site.presenceTest;
	if (!presence) return false;
	const tested = graphBindingMap(semanticGraph, undefined, site.componentName).get(presence.name);
	if (!tested) return false;
	const chunks = semanticGraph.markup.chunks;
	const armChunkIds = branchArmChunkIds(site, chunks);
	const presentChunk = chunks.find((chunk) => chunk.id === armChunkIds[presence.presentArm]);
	if (!presentChunk?.slots.some((slot) => slot.kind === 'child-component')) return false;
	return armChunkIds.every((chunkId, arm) => {
		const edgeIds = (chunks.find((chunk) => chunk.id === chunkId)?.slots ?? []).flatMap(
			(slot) => (slot.kind === 'child-component' ? [slot.componentEdgeId] : []),
		);
		if (edgeIds.length === 0) return true;
		if (arm !== presence.presentArm) return false;
		return edgeIds.every((edgeId) =>
			semanticGraph.componentEdges
				.find((edge) => edge.id === edgeId)
				?.props.some(
					(prop) =>
						prop.kind === 'graph-reference' &&
						readsGraphNode(prop.graphNodeId, tested.id, semanticGraph, new Set()),
				),
		);
	});
}

function readsGraphNode(
	graphNodeId: string,
	targetId: string,
	semanticGraph: SemanticGraphArtifact,
	seen: Set<string>,
): boolean {
	if (graphNodeId === targetId) return true;
	if (seen.has(graphNodeId)) return false;
	seen.add(graphNodeId);
	const binding = semanticGraph.graphBindings.find((candidate) => candidate.id === graphNodeId);
	return (binding?.dependencies ?? []).some((dependency) =>
		readsGraphNode(dependency.graphNodeId, targetId, semanticGraph, seen),
	);
}

// Spec 12 D2: an arm the browser renders by running its components says so, with the restructure that avoids it.
export function branchArmRendersInBrowserDiagnostic(input: {
	readonly kind: BranchSite['kind'];
	readonly testSource: string;
	readonly shown: ReadonlyArray<string>;
	readonly span?: SourceSpan | undefined;
	readonly symbolId?: string;
}): SymbolModulesDiagnostic {
	const label = input.kind === 'switch' ? '@switch' : '@if';
	const shown = input.shown.length > 0 ? input.shown.join(', ') : 'its components';
	return {
		code: BRANCH_ARM_RENDERS_IN_BROWSER_CODE,
		severity: 'warning',
		phase: 'public-render',
		title: `This ${label} renders ${shown} in the browser when it changes`,
		message: `when ${input.testSource} changes, the browser renders this ${label}'s content by running ${shown}, instead of rebuilding it from compiled markup. Each time the content appears, ${shown} starts fresh: anything it kept from the last time it was shown is gone.`,
		why: 'A flip rebuilds plain markup and value reads without running anything. Content that only running a component can produce is rendered in the browser the way the server rendered it, which loads that component and its records on the first flip.',
		...(input.span ? { primarySpan: input.span } : {}),
		passId: 'symbol-modules',
		artifactKeys: ['renderData', 'symbolResolver', 'symbolModules'],
		...(input.symbolId ? { symbolId: input.symbolId } : {}),
		source: input.testSource,
		suggestions: [
			{
				message: `To keep ${shown} and what it holds across changes, render it outside the ${label} and hide it with an attribute instead.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${BRANCH_ARM_RENDERS_IN_BROWSER_CODE}`,
	};
}
