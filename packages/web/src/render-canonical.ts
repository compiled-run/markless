import type { ResumeDomElement } from './resume.ts';
import type { CsrRenderArtifact, CsrRenderOutput, RenderTarget } from './render.ts';
import { materializeDomLocators } from './resume-locators.ts';
import type { PrerenderDataSurface } from './prerender/evaluator.ts';

// Installed by a compiled module whose tree reaches a storage() cell.
type StoragePlaneHost = {
	readonly __marklessStoragePlane?: () => Promise<typeof import('./fns/storage-plane.ts')>;
};

declare const __MARKLESS_BLOCK_CANCELS__: boolean;

const scopeIndexByTarget = new Map<RenderTarget, number>();

// A second live root on the page mints its element() ids under a segment of its own.
function elementIdScopeFor(target: RenderTarget): string {
	const held = new Set<number>();
	for (const [other, index] of scopeIndexByTarget)
		if ((other as { readonly isConnected?: boolean }).isConnected === false)
			scopeIndexByTarget.delete(other);
		else if (other !== target) held.add(index);
	let index = 0;
	while (held.has(index)) index++;
	scopeIndexByTarget.set(target, index);
	return index ? `v${index}:` : '';
}

export async function renderCanonicalClientOutput(
	component: CsrRenderArtifact,
	target: RenderTarget,
	elementIdScope: string = elementIdScopeFor(target),
): Promise<CsrRenderOutput> {
	const ownerDocument = (target as { readonly ownerDocument?: Document }).ownerDocument ??
		(typeof document === 'undefined' ? undefined : document);
	if (!ownerDocument) {
		throw new TypeError('Canonical client rendering requires a DOM document.');
	}
	if (component.renderData) {
		const authored = await (typeof component.renderData === 'function'
			? component.renderData()
			: component.renderData);
		const scoped = elementIdScope ? { ...authored, elementIdScope } : authored;
		// A client render has the visitor's saved storage() values at hand, so it renders with them.
		const surface = declaresStorage(scoped)
			? (await (globalThis as StoragePlaneHost).__marklessStoragePlane!()).withSavedStorageValues(scoped)
			: scoped;
		const loadSymbol = component.loadSymbol ?? missingCanonicalSymbol;
		const output = await (
			await import('./prerender/evaluator.ts')
		).renderPrerenderDataSurface(surface, loadSymbol, component.props);
		return clientOutputFromHtml(ownerDocument, output, {
			state: output.state,
			view: output.view,
			loadSymbol,
			renderData: () => surface,
		});
	}
	if (!component.renderSsr) {
		throw new TypeError(
			'render(App) requires a compiled TSUI artifact with a canonical render surface.',
		);
	}
	const output = await component.renderSsr(undefined, {
		...(elementIdScope ? { elementIdScope } : {}),
		...(await (globalThis as StoragePlaneHost).__marklessStoragePlane?.())?.savedStorageRenderContext,
	});
	return clientOutputFromHtml(ownerDocument, output, {
		state: output.state,
		view: output.view,
		loadSymbol: component.loadSymbol,
	});
}

function clientOutputFromHtml(
	ownerDocument: Document,
	output: Pick<CsrRenderOutput, 'structure'> & { readonly html: string },
	records: Pick<CsrRenderOutput, 'state' | 'view' | 'loadSymbol' | 'renderData' | 'structure'>,
): CsrRenderOutput {
	if (typeof __MARKLESS_BLOCK_CANCELS__ === 'undefined' || __MARKLESS_BLOCK_CANCELS__)
		records.structure = output.structure;
	const template = ownerDocument.createElement('template');
	template.innerHTML = output.html;
	const root =
		template.content.childNodes.length === 1
			? template.content.firstChild
			: template.content;
	if (!root) throw new Error('MARKLESS_CANONICAL_CLIENT_ROOT_MISSING');
	return {
		root: root as unknown as ResumeDomElement,
		...records,
		liveHostNodes: records.view
			? materializeDomLocators(
					root as unknown as ResumeDomElement,
					records.view.locators,
				)
			: undefined,
	};
}

// The protocol omits `storage` from a component with no storage cells.
const declaresStorage = (surface: PrerenderDataSurface, seen = new Set()): boolean =>
	!seen.has(surface) &&
	!!seen.add(surface) &&
	(Object.values(surface.components).some((definition) => definition.state.storage) ||
		Object.values(surface.imports).some((imported) => declaresStorage(imported, seen)));

function missingCanonicalSymbol(symbolId: string): never {
	throw new Error(`MARKLESS_CANONICAL_SYMBOL_MISSING: ${symbolId}`);
}
