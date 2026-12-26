// The pieces one compile of a block's entry file made, each placed at the span the compile records for it.
import type { CompileTsrxModuleResult, SourceSpan } from '../../../../packages/compiler/src/artifacts.ts';
import type { CodePiece, CodePieces } from './protocol.ts';

type Manifest = { readonly symbols: ReadonlyArray<{ readonly symbolId: string; readonly virtualModuleId: string }> };

/** Every graph node and planned symbol of `result`, in source order, those the compile gives no span last. */
export function piecesOf(result: CompileTsrxModuleResult, manifest: Manifest | undefined, file: string): CodePieces {
	const graph = result.semanticGraph;
	const own = (span: SourceSpan | undefined) => (span && span.filename === graph.filename ? span : undefined);
	const declared = new Map<string, SourceSpan>();
	for (const local of graph.localDeclarations)
		if (local.scope === 'component' && local.declarationSpan) declared.set(`${local.componentName}\0${local.name}`, local.declarationSpan);
	const nodeSpans = new Map<string, SourceSpan>();
	for (const read of graph.templateReads)
		if (read.computedGraphNodeId && read.sourceSpan) nodeSpans.set(read.computedGraphNodeId, read.sourceSpan);
	for (const site of graph.branchSites)
		if (site.testComputedGraphNodeId && site.keywordSpan) nodeSpans.set(site.testComputedGraphNodeId, site.keywordSpan);
	for (const binding of graph.graphBindings) {
		const span = binding.sourceSpan ?? declared.get(`${binding.componentName}\0${binding.name}`);
		if (span && !nodeSpans.has(binding.id)) nodeSpans.set(binding.id, span);
	}
	const modules = new Map(manifest?.symbols.map((entry) => [entry.symbolId, entry.virtualModuleId]));
	const tags = new Map(graph.hostNodes.map((host) => [host.id, host.tagName]));

	const pieces: CodePiece[] = graph.graphBindings.map((binding) => placed({ id: binding.id, kind: binding.kind, node: true }, own(nodeSpans.get(binding.id))));
	for (const symbol of result.symbolResolver.symbols) {
		const base = { id: symbol.id, kind: symbol.kind, node: false, ...(modules.has(symbol.id) && { module: modules.get(symbol.id) }) };
		switch (symbol.kind) {
			case 'event-handler':
				pieces.push(placed({ ...base, detail: symbol.eventName }, own(symbol.sourceSpan)));
				break;
			case 'callback-prop':
				pieces.push(placed({ ...base, detail: symbol.propName }, own(symbol.sourceSpan)));
				break;
			case 'behavior':
				pieces.push(placed(base, own(symbol.graphAccess?.sourceSpan)));
				break;
			case 'dom-update': {
				const read = graph.templateReads.find(
					(r) => r.hostNodeId === symbol.hostNodeId && (r.computedGraphNodeId ? r.computedGraphNodeId === symbol.graphNodeId : r.source === symbol.source),
				);
				pieces.push(placed({ ...base, detail: tags.get(symbol.hostNodeId) }, own(read?.sourceSpan ?? nodeSpans.get(symbol.graphNodeId))));
				break;
			}
			case 'branch-update': {
				const site = graph.branchSites.find((s) => s.id === symbol.branchSiteId);
				pieces.push(placed({ ...base, detail: site?.kind }, own(site?.keywordSpan)));
				break;
			}
			case 'async-boundary-update':
				pieces.push(placed(base, own(graph.asyncBoundaries.find((b) => b.id === symbol.boundaryId)?.keywordSpan)));
				break;
			default:
				pieces.push(placed(base, own(nodeSpans.get(symbol.graphNodeId))));
		}
	}
	const order = (piece: CodePiece) => piece.start ?? Number.MAX_SAFE_INTEGER;
	return { file, pieces: pieces.sort((a, b) => order(a) - order(b)) };
}

function placed({ detail, ...piece }: Omit<CodePiece, 'start' | 'end'>, span: SourceSpan | undefined): CodePiece {
	const named = detail === undefined ? piece : { ...piece, detail };
	return span ? { ...named, start: span.start, end: span.end } : named;
}
