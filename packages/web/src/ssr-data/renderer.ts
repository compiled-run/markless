import { PROJECTION_MARK_PATTERN, PROJECTION_MARK_PREFIX } from '../fns/projection-html.ts';
import { marklessAttributeValue } from '../dom-attribute.ts';
import type { KeepParts } from '../fns/keep-parts-hook.ts';
import { PROTOCOL_ROW_COMMENT } from '../../../serializer/src/protocol/page-markers.ts';
import {
	MARKLESS_DEFERRED_COUNT_CLOSE,
	MARKLESS_DEFERRED_COUNT_NAME,
	MARKLESS_DEFERRED_COUNT_OPEN,
} from './deferred-count.ts';
import { marklessIsThenable, marklessSettled, marklessThen, type Awaitable } from './awaitable.ts';
import {
	MARKLESS_WIDGET_INSTANCE_KEY,
	marklessRosterPositions,
} from '../prerender/shared-seed-slot.ts';
import {
	ASYNC_BOUNDARY_ARM,
	renderPayloadScripts,
	type ProtocolStatePayload,
	type ProtocolViewPayload,
	type RenderedPayloadScripts,
} from '@markless/serializer';
import type { ProtocolRepeatKeyParts } from '@markless/serializer/protocol';

// False when no @for of the app joins its key from fields, so each joined-key branch folds away.
declare const __MARKLESS_JOINED_KEYS__: boolean;

export type SsrDataResidue =
	| {
			readonly kind: 'graph-read';
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
	  }
	| {
			readonly kind: 'repeat-item';
			readonly repeatId: string;
			readonly path: ReadonlyArray<string>;
	  }
	| { readonly kind: 'authored-expression'; readonly source: string }
	// `idref` marks the REFERENCING side: the one side that can find no element to
	// name in this widget, and then writes no attribute rather than a dangling id.
	| {
			readonly kind: 'element-handle-id';
			readonly handleGraphNodeId: string;
			readonly idref?: true;
	  }
	// Several handles named by one IDREF position HTML defines as a list. The
	// compiled reader joins the ids of the handles this render actually bound, so
	// a description and an error are named together and neither dangles.
	| {
			readonly kind: 'element-handle-id-list';
			readonly handleGraphNodeIds: ReadonlyArray<string>;
	  };

export type SsrDataCoordinate =
	| { readonly kind: 'child-index'; readonly path: ReadonlyArray<number> }
	| { readonly kind: 'comment-anchor'; readonly path: ReadonlyArray<number> };

type LocatedSlot = { readonly staticIndex: number; readonly coordinate: SsrDataCoordinate };

type SsrOperand = { readonly literal: string } | (SsrDataResidue & { readonly raw?: true });

export type SsrDataSlot = LocatedSlot &
	(
		| {
				readonly kind: 'text';
				readonly residue: SsrDataResidue;
				readonly raw?: boolean;
				readonly selectValue?: SsrOperand;
				/** In a `<style>`: CSS as written, but for a `<` that could begin or end an element (in an <svg> a <style> is markup too). */
				readonly inStyle?: boolean;
		  }
		| {
				readonly kind: 'attribute';
				readonly name: string;
				readonly residue: SsrDataResidue;
				readonly alwaysPresent?: true;
				/** What the option it stands on is named by, the first of these that is there; the slot is then its `selected`. */
				readonly optionValue?: ReadonlyArray<SsrOperand>;
		  }
		| {
				readonly kind: 'spread-attributes';
				readonly residue: SsrDataResidue;
				readonly excludeNames: ReadonlyArray<string>;
		  }
		| {
				readonly kind: 'child-component';
				readonly componentEdgeId: string;
				readonly childComponentName: string;
				readonly childTemplateId: string;
				readonly projectionChunkId?: string;
				/** The value of the select this stands in. */
				readonly selectValue?: SsrOperand;
				/** The child puts its children in a select, so they are drawn where it places them. */
				readonly drawnInPlace?: true;
		  }
		| {
				readonly kind: 'branch';
				readonly branchSiteId: string;
				readonly armTemplateIds: ReadonlyArray<string>;
		  }
		| {
				readonly kind: 'repeat';
				readonly repeatId: string;
				readonly rowTemplateId: string;
				readonly emptyTemplateId?: string;
				readonly textBeside?: 'after' | 'around';
		  }
		| {
				readonly kind: 'async';
				readonly boundaryId: string;
				readonly armTemplateIds: Readonly<{
					readonly try: string;
					readonly pending?: string;
					readonly catch?: string;
				}>;
		  }
		| {
				readonly kind: 'dynamic-host';
				readonly hostNodeId: string;
				readonly cardinality: 'zero-or-one';
				readonly nullishTag: 'omit';
				readonly tag: SsrDataResidue;
				readonly staticAttributes: Readonly<Record<string, string>>;
				readonly attributeSlots: ReadonlyArray<
					| {
							readonly kind: 'attribute';
							readonly name: string;
							readonly residue: SsrDataResidue;
					  }
					| {
							readonly kind: 'spread';
							readonly residue: SsrDataResidue;
							readonly excludeNames?: ReadonlyArray<string>;
					  }
				>;
				readonly childChunkId: string;
		  }
	);

export type SsrDataChunk = {
	readonly id: string;
	readonly kind:
		| 'template'
		| 'branch-arm'
		| 'async-arm'
		| 'repeat-row'
		| 'repeat-empty'
		| 'dynamic-host-children';
	readonly componentName: string;
	readonly statics: ReadonlyArray<string>;
	readonly hosts: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly tagName: string;
		readonly coordinate: { readonly kind: 'child-index'; readonly path: ReadonlyArray<number> };
	}>;
	readonly slots: ReadonlyArray<SsrDataSlot>;
	/** Elements no record addresses, counted between hosts and slots in coordinate order. */
	readonly inertElements?: ReadonlyArray<number>;
};

export type SsrRenderData = {
	readonly root: { readonly componentName: string; readonly templateId: string } | null;
	readonly chunks: ReadonlyArray<SsrDataChunk>;
	readonly repeats: ReadonlyArray<{
		readonly repeatId: string;
		readonly collectionGraphNodeId?: string;
		readonly collectionSource?: string;
		readonly collectionPath?: ReadonlyArray<string>;
		readonly keyPath?: ReadonlyArray<string>;
		readonly keyParts?: ProtocolRepeatKeyParts;
		// Set only for `key row`: read the item itself as the key.
		readonly itemKey?: true;
		readonly rowChunkId: string;
		readonly emptyChunkId?: string;
		readonly rowRange?: true;
	}>;
	readonly boundaries: ReadonlyArray<{
		readonly boundaryId: string;
		readonly runnerGraphNodeId: string | null;
		readonly initiallyServedArm: number;
		readonly armChunkIds: Readonly<{
			readonly try: string;
			readonly pending?: string;
			readonly catch?: string;
		}>;
		readonly errorGraphNodeId?: string;
	}>;
	readonly branches?: ReadonlyArray<{
		readonly branchSiteId: string;
		readonly asyncBoundaryId?: string;
		readonly testReads?: ReadonlyArray<{
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
		}>;
		// The authored test, for an arm the compiler could not reduce to one graph
		// read: the browser answers it through the component's compiled reader.
		readonly testSource?: string;
		// An `@else if` chain or condition-case `@switch` answers its arm index here, read in place of `testSource`.
		readonly armIndexSource?: string;
		readonly armTests?: ReadonlyArray<unknown>;
	}>;
};

/** One `@for` row as the markup inside it reads it, and the row around it. */
export type SsrDataRow = Pick<
	SsrDataReadContext,
	'repeatItem' | 'repeatIndex' | 'repeatId' | 'repeatKey' | 'repeatOuter'
>;

export type SsrDataReadContext = {
	readonly chunkId: string;
	readonly repeatItem?: unknown;
	readonly repeatIndex?: number;
	// The row this context renders, and the row enclosing it, so a nested row reads an enclosing item by its repeat.
	readonly repeatId?: string;
	readonly repeatOuter?: SsrDataRow;
	// The row's authored key, so a child composed inside it takes its own identity.
	readonly repeatKey?: unknown;
	readonly asyncError?: unknown;
	readonly projectionHtml?: string | PlacedChildren;
	readonly sharedSeeds?: ReadonlyMap<string, unknown>;
	// The row segment a keyed row's projected elements carry, so each row locates its own.
	readonly hostSegment?: string;
	// Inside an arm this render is bringing into the DOM for the first time, so
	// the components it holds are new instances rather than live ones.
	readonly freshInstances?: boolean;
	// The @try blocks this context renders inside, outermost first.
	readonly enclosingBoundaryIds?: ReadonlyArray<string>;
};

export type SsrDataStructure = {
	readonly locators: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly tagName: string;
		readonly index: number;
	}>;
	readonly anchors: ReadonlyArray<{
		// An arm-branch's comment indexes count only the page's comments around it.
		readonly kind: 'branch' | 'async' | 'arm-branch';
		readonly id: string;
		readonly startIndex: number;
		readonly endIndex: number;
		readonly elementStart: number;
		readonly elementEnd: number;
		readonly html: string;
		/** The arm a branch or @try painted: a served @try arm's branch is wired to it, since its test reads nothing until the browser derives it. */
		readonly arm?: number;
		/** The id of the anchor this one renders directly inside. */
		readonly outer?: string;
		/** A @try in a keyed row: the boundary's own id, which `id` qualifies with the row. */
		readonly site?: string;
	}>;
	readonly elementCount: number;
	/** Repeat slots walked by this render, including their id prefix. */
	readonly repeatIds?: ReadonlyArray<string>;
	/** Component edges this render placed a child through, including their id prefix. */
	readonly componentEdgeIds?: ReadonlyArray<string>;
};

export type SsrDataCoordinates = {
	readonly locators: ReadonlyArray<{
		readonly chunkId: string;
		readonly hostNodeId: string;
		readonly tagName: string;
		readonly coordinate: SsrDataCoordinate;
	}>;
	readonly anchors: ReadonlyArray<{
		readonly chunkId: string;
		readonly kind: 'branch' | 'repeat' | 'async' | 'child-component' | 'dynamic-host';
		readonly id: string;
		readonly coordinate: SsrDataCoordinate;
	}>;
};

export type RenderSsrDataInput = {
	readonly renderData: SsrRenderData;
	// Only a module whose markup spreads attributes passes it, so pages without a spread never load the name table.
	readonly attributeName?: (name: string) => string;
	readonly selectOptions?: SelectOptions;
	// Only an owner whose keyed rows project elements passes it: the row segment those elements take.
	readonly projectionSegment?: (context: SsrDataReadContext) => { readonly hostSegment?: string };
	// Only an owner with a @try inside a keyed row passes it: the rows that name each row's boundary.
	readonly rowSegment?: (context: SsrDataReadContext) => string | undefined;
	readonly idPrefix?: string;
	// The repeat row the root chunk renders inside, for a caller that starts the
	// render partway down a component's tree: a `@for` row's projection chunk.
	readonly rootContext?: {
		readonly item?: unknown;
		readonly index?: number;
		readonly key?: unknown;
		readonly hostSegment?: string;
	} & Pick<SsrDataReadContext, 'repeatId' | 'repeatOuter'>;
	// The branch whose arm this render is bringing into the DOM: everything
	// inside it is a new instance, so its own state starts from its declaration.
	readonly freshBranchSiteId?: string;
	// What the component that placed this one seeded: it travels the composed
	// edge as well as the projection, because a part may sit behind either.
	readonly sharedSeeds?: ReadonlyMap<string, unknown>;
	readonly read: (residue: SsrDataResidue, context: SsrDataReadContext) => Awaitable<unknown>;
	readonly renderChild?: (
		slot: Extract<SsrDataSlot, { readonly kind: 'child-component' }>,
		context: SsrDataReadContext,
	) => Awaitable<{
		readonly html: string;
		readonly coordinates?: SsrDataCoordinates;
		readonly structure?: SsrDataStructure;
		readonly structureTokens?: ReadonlyArray<StructureToken>;
		readonly elementCount?: number;
	}>;
	// Runs the projecting component's body before its projected children render.
	readonly seedChild?: (
		slot: Extract<SsrDataSlot, { readonly kind: 'child-component' }>,
		context: SsrDataReadContext,
	) => Awaitable<ReadonlyMap<string, unknown> | undefined>;
	readonly selectBranchArm?: (
		slot: Extract<SsrDataSlot, { readonly kind: 'branch' }>,
		context: SsrDataReadContext,
	) => Awaitable<number>;
	readonly repeatItems?: (
		slot: Extract<SsrDataSlot, { readonly kind: 'repeat' }>,
		context: SsrDataReadContext,
	) => Awaitable<ReadonlyArray<unknown> | null | undefined>;
	readonly selectAsyncArm?: (
		slot: Extract<SsrDataSlot, { readonly kind: 'async' }>,
		context: SsrDataReadContext,
	) => Awaitable<number | { readonly arm: number; readonly error?: unknown }>;
	readonly state?: ProtocolStatePayload;
	readonly view?: ProtocolViewPayload;
};

export type RenderSsrDataOutput = {
	readonly html: string;
	readonly state?: ProtocolStatePayload;
	readonly view?: ProtocolViewPayload;
	readonly payloadScripts?: RenderedPayloadScripts;
	readonly coordinates: SsrDataCoordinates;
	readonly structure: SsrDataStructure;
	/** Internal composition stream; child renderers return it without reparsing HTML. */
	readonly structureTokens: ReadonlyArray<StructureToken>;
};

export type StructureToken =
	| { readonly kind: 'element'; readonly hostNodeId: string; readonly tagName: string }
	| {
			readonly kind: 'comment';
			readonly anchorKind: 'branch' | 'async' | 'arm-branch';
			readonly anchorId: string;
			readonly edge: 'start' | 'end';
			readonly anchorHtml?: string;
			readonly arm?: number;
			readonly site?: string;
	  };

export type RenderedPart = { readonly html: string; readonly tokens: ReadonlyArray<StructureToken> };

/** Children not drawn yet: the component they are handed to draws them where it places them. */
export type PlacedChildren = {
	/** Their markup once drawn. */
	html: string;
	tokens: ReadonlyArray<StructureToken>;
	/** The component's own markup holds their tokens, or no block showed them. */
	readonly consumed: true;
	inAsyncArm: boolean;
	place(context: Pick<SsrDataReadContext, 'sharedSeeds' | 'enclosingBoundaryIds'>): Awaitable<RenderedPart>;
};

type SharedSeeds = ReadonlyMap<string, unknown> | undefined;

/** What a module needs whose select is filled by other components, or whose options stand in another one's select. */
export type SelectOptions = {
	render(
		slot: SsrDataSlot,
		context: SsrDataReadContext,
		renderSlot: (slot: SsrDataSlot, context: SsrDataReadContext) => Awaitable<RenderedPart>,
		read: RenderSsrDataInput['read'],
	): Awaitable<RenderedPart>;
	/** Draws the children of a component, or leaves that to where it places them. */
	children(
		slot: Extract<SsrDataSlot, { readonly kind: 'child-component' }>,
		seeds: SharedSeeds,
		around: SharedSeeds,
		draw: (seeds: SharedSeeds) => Awaitable<RenderedPart>,
	): Awaitable<RenderedPart> | PlacedChildren;
	/** The row's own markup, when it is one component whose children are drawn where it places them. */
	rowChunkId(chunks: SsrRenderData['chunks'], componentEdgeId: string | undefined): string | undefined;
	/** Leaves plain markup in the props of a component that is drawn. */
	settle(props: { children?: unknown } | undefined): Awaitable<void>;
};

/**
 * The HTML side splices a projection INSIDE the child, at the
 * `{children}` position; the token side used to append it after the child's own
 * tokens, so the served locator table stopped naming the element a document walk
 * reaches at that index. The child is the only party that knows where its
 * `{children}` landed, so the projection's token span rides the projection HTML
 * into the child render and the child's own `{children}` slot reports it back:
 * `renderChunk` then sorts it by that slot's coordinate, exactly as it sorts the
 * child's own hosts. The projection mark is the carrier. It is stripped by the
 * same slot that reports the tokens, so it never reaches the served bytes.
 */

type ProjectionSpan = {
	readonly key: string;
	readonly mark: string;
	readonly tokens: ReadonlyArray<StructureToken>;
	consumed: boolean;
	inAsyncArm: boolean;
};

type ProjectionTable = { readonly spans: Map<string, ProjectionSpan>; next: number };

// Keyed by a counter rather than by the projection HTML: two renders in flight at
// once (concurrent requests, or `@for` rows rendered with Promise.all) can produce
// byte-identical projections whose tokens name different hosts.
// One table per process, not per module copy: a parent and its child may run different copies of this module, when a
// dev server reloads it mid-render or a dependency ships its own.
const projections = ((globalThis as { __marklessProjections?: ProjectionTable }).__marklessProjections ??= {
	spans: new Map(),
	next: 0,
});

function openProjectionSpan(tokens: ReadonlyArray<StructureToken>): ProjectionSpan {
	const key = String(projections.next++);
	const span: ProjectionSpan = {
		key,
		mark: `${PROJECTION_MARK_PREFIX}${key}-->`,
		tokens,
		consumed: false,
		inAsyncArm: false,
	};
	projections.spans.set(key, span);
	return span;
}

/**
 * Takes the marks out of one slot's text and answers with the token spans they
 * carried. `inDocument` is false when the text is being escaped into a text node
 * or an attribute: the projection's markup is then not in the DOM at all, so its
 * tokens must be dropped rather than counted.
 */
function claimProjectionSpans(
	text: string,
	inDocument: boolean,
	inAsyncArm: boolean,
): { readonly text: string; readonly tokens: ReadonlyArray<StructureToken> } {
	if (!text.includes(PROJECTION_MARK_PREFIX)) return { text, tokens: [] };
	const tokens: StructureToken[] = [];
	const stripped = text.replaceAll(PROJECTION_MARK_PATTERN, (_match, key: string) => {
		const span = projections.spans.get(key);
		if (!span) return '';
		// A child that renders `{children}` twice puts one token stream in two
		// places; the tokens are counted once, where the first copy landed.
		if (inDocument && !span.consumed) tokens.push(...span.tokens);
		span.consumed = true;
		if (inAsyncArm) span.inAsyncArm = true;
		return '';
	});
	return { text: stripped, tokens };
}

/** Belt and braces: a mark must never reach the served bytes. */
function withoutProjectionMarks(html: string): string {
	return html.includes(PROJECTION_MARK_PREFIX)
		? html.replaceAll(PROJECTION_MARK_PATTERN, '')
		: html;
}

/**
 * The splice for a child that is NOT rendered by this renderer — a hand-written
 * Link-style component that interpolates `children` into a string it built itself.
 * No slot reported the position, but the mark is still sitting in the returned
 * HTML, so the position is read off the bytes: count the start tags and the
 * framework's own comments that precede it, then take that many tokens.
 */
function spliceTokensAtMark(
	tokens: ReadonlyArray<StructureToken>,
	htmlBeforeMark: string,
	projectionTokens: ReadonlyArray<StructureToken>,
): ReadonlyArray<StructureToken> {
	const elements = htmlBeforeMark.match(/<[a-zA-Z][a-zA-Z0-9:_.-]*/g)?.length ?? 0;
	const comments = htmlBeforeMark.match(/<!--\/?markless:/g)?.length ?? 0;
	let seenElements = 0;
	let seenComments = 0;
	let index = 0;
	while (index < tokens.length && (seenElements < elements || seenComments < comments)) {
		if (tokens[index]!.kind === 'element') seenElements++;
		else seenComments++;
		index++;
	}
	return [...tokens.slice(0, index), ...projectionTokens, ...tokens.slice(index)];
}

/**
 * Runs one child render with a projection's token span registered, for a caller
 * that places a projection itself rather than through `renderChunk` - the client
 * mint of a `@for` row whose component projects children. `consumed` answers
 * whether the child's own `{children}` slot reported the span back.
 */
export function withProjectionSpan<T>(
	tokens: ReadonlyArray<StructureToken>,
	render: (mark: string) => Awaitable<T>,
): Awaitable<{ readonly result: T; readonly consumed: boolean }> {
	const span = openProjectionSpan(tokens);
	const release = () => projections.spans.delete(span.key);
	let rendered;
	try {
		rendered = render(span.mark);
	} catch (error) {
		release();
		throw error;
	}
	return marklessSettled(rendered, release, (result) => ({ result, consumed: span.consumed }));
}

export function projectionNotRenderedError(
	componentName: string,
	edgeId: string,
): Error & Record<string, unknown> {
	return projectionError(
		'MARKLESS_PROJECTION_NOT_RENDERED',
		`<${componentName}> was given projected children but never rendered them, so they are counted by the served locator table and absent from the served HTML. Render \`{children}\` somewhere in <${componentName}>'s own markup, including inside an @if/@else arm.`,
		componentName,
		edgeId,
	);
}

function projectionError(
	code: string,
	text: string,
	componentName: string,
	edgeId: string,
): Error & Record<string, unknown> {
	const error = new Error(`${code}: ${text}`) as Error & Record<string, unknown>;
	error.code = code;
	error.severity = 'error';
	error.phase = 'runtime';
	error.componentName = componentName;
	error.componentEdgeId = edgeId;
	error.docsUrl = `https://markless.dev/errors/${code}`;
	return error;
}

function isLiveToken(token: StructureToken): boolean {
	return token.kind === 'comment' || token.hostNodeId !== '';
}

export function renderSsrData(input: RenderSsrDataInput): Awaitable<RenderSsrDataOutput> {
	const keep = (globalThis as Record<symbol, KeepParts | undefined>)[Symbol.for('markless.keep-parts')];
	const idPrefix = input.idPrefix ?? '';
	const chunks = new Map(input.renderData.chunks.map((chunk) => [chunk.id, chunk]));
	const locators: Array<SsrDataCoordinates['locators'][number]> = [];
	const anchors: Array<SsrDataCoordinates['anchors'][number]> = [];
	const rootId = input.renderData.root?.templateId;

	return marklessThen(
		rootId
			? renderChunk(rootId, { ...input.rootContext, sharedSeeds: input.sharedSeeds })
			: ({ html: '', tokens: [] } as RenderedPart),
		(rendered): RenderSsrDataOutput => {
			const payloadScripts =
				input.state && input.view
					? renderPayloadScripts({ state: input.state, view: input.view })
					: undefined;

			return {
				html: rendered.html,
				...(input.state ? { state: input.state } : {}),
				...(input.view ? { view: input.view } : {}),
				...(payloadScripts ? { payloadScripts } : {}),
				coordinates: { locators, anchors },
				structure: {
					...materializeStructure(rendered.tokens),
					repeatIds: anchors.flatMap((anchor) =>
						anchor.kind === 'repeat' ? [anchor.id] : [],
					),
					componentEdgeIds: anchors.flatMap((anchor) =>
						anchor.kind === 'child-component' ? [anchor.id] : [],
					),
				},
				structureTokens: rendered.tokens,
			};
		},
	);

	function renderChunk(
		chunkId: string,
		// The async-arm path forwards the caller's read context.
		repeat: {
			readonly item?: unknown;
			readonly index?: number;
			readonly key?: unknown;
		} & Partial<SsrDataReadContext>,
	): Awaitable<RenderedPart> {
		const chunk = chunks.get(chunkId);
		if (!chunk) throw new Error(`MARKLESS_SSR_DATA_CHUNK_MISSING: ${chunkId}`);
		const hostPrefix = idPrefix + (repeat.hostSegment ?? '');
		for (const host of chunk.hosts)
			locators.push({
				chunkId: `${idPrefix}${chunkId}`,
				...host,
				hostNodeId: `${hostPrefix}${host.hostNodeId}`,
			});

		const slotsByStatic = new Map<number, SsrDataSlot[]>();
		for (const slot of chunk.slots) {
			const group = slotsByStatic.get(slot.staticIndex) ?? [];
			group.push(slot);
			slotsByStatic.set(slot.staticIndex, group);
		}

		const context: SsrDataReadContext = {
			chunkId,
			...(repeat.item !== undefined ? { repeatItem: repeat.item } : {}),
			...(repeat.index !== undefined ? { repeatIndex: repeat.index } : {}),
			repeatId: repeat.repeatId,
			repeatOuter: repeat.repeatOuter,
			repeatKey: repeat.key,
			freshInstances: repeat.freshInstances,
			enclosingBoundaryIds: repeat.enclosingBoundaryIds,
			hostSegment: repeat.hostSegment,
			sharedSeeds: repeat.sharedSeeds,
			...(repeat.asyncError !== undefined ? { asyncError: repeat.asyncError } : {}),
		};
		// Statics and slots as one ordered stream, so a slot that answers with a
		// promise resumes the walk exactly where it stopped.
		const parts: Array<string | SsrDataSlot> = [];
		for (let index = 0; index < chunk.statics.length; index++) {
			const slots = slotsByStatic.get(index) ?? [];
			parts.push(withoutSlotMarker(chunk.statics[index] ?? '', index, slots));
			for (const slot of slots) parts.push(slot);
		}

		let html = '';
		const renderedSlots = new Map<SsrDataSlot, RenderedPart>();
		const walk = (from: number): Awaitable<void> => {
			for (let index = from; index < parts.length; index++) {
				const part = parts[index]!;
				if (typeof part === 'string') {
					html += part;
					continue;
				}
				const rendered = input.selectOptions
					? input.selectOptions.render(part, context, renderSlot, input.read)
					: renderSlot(part, context);
				if (marklessIsThenable(rendered)) {
					const next = index + 1;
					return rendered.then((settled) => {
						renderedSlots.set(part, settled);
						html += settled.html;
						return walk(next);
					});
				}
				renderedSlots.set(part, rendered);
				html += rendered.html;
			}
			return undefined;
		};

		return marklessThen(walk(0), (): RenderedPart => {
			const inert = chunk.inertElements;
			const ordered = [
				...chunk.hosts.map((host) => ({
					path: host.coordinate.path,
					order: 0,
					tokens: [
						{
							kind: 'element',
							hostNodeId: `${hostPrefix}${host.hostNodeId}`,
							tagName: host.tagName,
						},
					] as StructureToken[],
				})),
				...chunk.slots.map((slot, order) => ({
					path: slot.coordinate.path,
					order: order + 1,
					tokens: renderedSlots.get(slot)?.tokens ?? [],
				})),
			].sort((left, right) => comparePath(left.path, right.path) || left.order - right.order);
			const tokens: StructureToken[] = [];
			for (let index = 0; index <= ordered.length; index++) {
				for (let count = inert?.[index] ?? 0; count > 0; count--)
					tokens.push(INERT_ELEMENT_TOKEN);
				for (const token of ordered[index]?.tokens ?? []) tokens.push(token);
			}
			return { html, tokens };
		});
	}

	// `{children}` in an arm not taken serves no projection: spend its span, count no tokens.
	function releaseSkippedProjections(
		chunkIds: ReadonlyArray<string | undefined>,
		context: SsrDataReadContext,
		inAsyncArm = (context.enclosingBoundaryIds?.length ?? 0) > 0,
	): void {
		for (const chunkId of chunkIds)
			for (const slot of (chunkId && chunks.get(chunkId)?.slots) || []) {
				if (slot.kind === 'text') {
					const value =
						slot.raw && slot.residue.kind === 'graph-read'
							? input.read(slot.residue, context)
							: 0;
					if (typeof value === 'string') claimProjectionSpans(value, false, inAsyncArm);
				} else if (slot.kind === 'branch')
					releaseSkippedProjections(slot.armTemplateIds, context, inAsyncArm);
				else if (slot.kind === 'async')
					releaseSkippedProjections(Object.values(slot.armTemplateIds), context, true);
				else if (slot.kind === 'repeat')
					releaseSkippedProjections([slot.rowTemplateId, slot.emptyTemplateId], context, inAsyncArm);
				else if (slot.kind === 'child-component')
					releaseSkippedProjections([slot.projectionChunkId], context, inAsyncArm);
				else if (slot.kind === 'dynamic-host')
					releaseSkippedProjections([slot.childChunkId], context, inAsyncArm);
			}
	}

	function renderSlot(slot: SsrDataSlot, context: SsrDataReadContext): Awaitable<RenderedPart> {
		switch (slot.kind) {
			case 'text':
				return marklessThen(input.read(slot.residue, context), (value) => {
					// The `{children}` of a projecting component is exactly this slot: it
					// reports the projection's token span so `renderChunk` can sort it into
					// the child's own stream by this slot's coordinate.
					const claimed = claimProjectionSpans(
						String(value ?? ''),
						slot.raw === true,
						(context.enclosingBoundaryIds?.length ?? 0) > 0,
					);
					if (slot.raw) return { html: claimed.text, tokens: claimed.tokens };
					return { html: value == null ? '' : escapeHtml(claimed.text, slot.inStyle), tokens: [] };
				});
			case 'attribute':
				return marklessThen(input.read(slot.residue, context), (value) => ({
					// The name and quotes are already in the statics, so an absent value
					// writes nothing rather than the word "undefined" into them.
					html: slot.alwaysPresent
						? escapeHtml(marklessAttributeValue(slot.name, value) ?? '')
						: renderAttribute(slot.name, value),
					tokens: [],
				}));
			case 'spread-attributes':
				return marklessThen(input.read(slot.residue, context), (value) => ({
					html: renderSpreadAttributes(value, slot.excludeNames, input.attributeName),
					tokens: [],
				}));
			case 'child-component': {
				anchors.push(anchorRecord(idPrefix, context.chunkId, slot, slot.componentEdgeId));
				// The widget root reads the same seed map its projected parts read, so the
				// pass runs once and its answer travels the root edge as well as the projection.
				// It runs with no projection too: a childless widget root still has to learn
				// which instance it is before anything inside it mints an id.
				return marklessThen(input.seedChild?.(slot, context), (childSeeds) => {
					// A projection renders inside the row that placed it, so the row travels with it.
					const draw = (sharedSeeds: SharedSeeds) =>
						renderChunk(slot.projectionChunkId!, {
							item: context.repeatItem,
							index: context.repeatIndex,
							key: context.repeatKey,
							repeatId: context.repeatId,
							repeatOuter: context.repeatOuter,
							sharedSeeds,
							enclosingBoundaryIds: context.enclosingBoundaryIds,
							freshInstances: context.freshInstances,
							...input.projectionSegment?.(context),
						});
					return marklessThen(
						!slot.projectionChunkId
							? undefined
							: input.selectOptions
								? input.selectOptions.children(slot, childSeeds, context.sharedSeeds, draw)
								: draw(childSeeds),
						(projection: RenderedPart | PlacedChildren | undefined): Awaitable<RenderedPart> => {
							const placed = projection && 'place' in projection && projection;
							if (!input.renderChild)
								throw new Error(
									`MARKLESS_SSR_DATA_CHILD_RENDERER_MISSING: ${slot.componentEdgeId}`,
								);
							// Nothing to splice when the projection contributes no structure, so the
							// mark is spent only where it buys something.
							const span =
								projection && projection.tokens.length > 0
									? openProjectionSpan(projection.tokens)
									: undefined;
							const release = () => {
								if (span) projections.spans.delete(span.key);
							};
							let pending;
							try {
								const childContext = {
									...context,
									...(childSeeds
										? {
												sharedSeeds: rootEdgeSeeds(
													childSeeds,
													context.sharedSeeds,
												),
											}
										: {}),
									...(projection
										? { projectionHtml: placed || (span?.mark ?? '') + projection.html }
										: {}),
								};
								// A derive-time roster position is asked with two ids and no context,
								// so the seeds it counts within are published here — one statement
								// before the child body that asks, with nothing async between.
								const positions = marklessRosterPositions(childContext.sharedSeeds);
								if (positions) positions.seeds = childContext.sharedSeeds;
								pending = input.renderChild(slot, childContext);
							} catch (error) {
								release();
								throw error;
							}
							return marklessSettled(pending, release, (child): RenderedPart => {
								if (!child || typeof child !== 'object')
									throw new Error(
										`MARKLESS_SSR_DATA_CHILD_STRUCTURE_MISSING: ${slot.componentEdgeId}`,
									);
								if (child.coordinates) {
									locators.push(...child.coordinates.locators);
									anchors.push(...child.coordinates.anchors);
								}
								const childTokens =
									'structureTokens' in child
										? (
												child as {
													readonly structureTokens?: ReadonlyArray<StructureToken>;
												}
											).structureTokens
										: undefined;
								const childElementCount =
									'elementCount' in child &&
									typeof child.elementCount === 'number'
										? child.elementCount
										: undefined;
								if (!childTokens && childElementCount === undefined)
									throw new Error(
										`MARKLESS_SSR_DATA_CHILD_STRUCTURE_MISSING: ${slot.componentEdgeId}`,
									);
								const countTokens = Array.from(
									{ length: childElementCount ?? 0 },
									(_, index) => ({
										kind: 'element' as const,
										hostNodeId: `${idPrefix}__child:${slot.componentEdgeId}:${index}`,
										tagName: '*',
									}),
								);
								const baseTokens = childTokens ?? countTokens;
								const html = keep
									? keep(
											withoutProjectionMarks(child.html),
											projection?.html,
											child,
										)
									: withoutProjectionMarks(child.html);
								// Spliced: the child's own `{children}` slot already placed the projection
								// where the HTML puts it, so appending it again would double-count it.
								const held = placed || span;
								if (held?.inAsyncArm && held.tokens.some(isLiveToken))
									throw projectionError(
										'MARKLESS_PROJECTION_LIVE_IN_TRY',
										`<${slot.childComponentName}> renders its projected children inside a @try, and those children read state or handle events. The browser redraws a @try arm from static markup, so they would render but never update or respond. Keep \`{children}\` outside the @try in <${slot.childComponentName}>, or write the @try in the component that owns the projected markup.`,
										slot.childComponentName,
										slot.componentEdgeId,
									);
								if (held?.consumed) return { html, tokens: baseTokens };
								if (span) {
									const markAt = child.html.indexOf(span.mark);
									if (markAt < 0)
										throw projectionNotRenderedError(
											slot.childComponentName,
											slot.componentEdgeId,
										);
									return {
										html,
										tokens: spliceTokensAtMark(
											baseTokens,
											child.html.slice(0, markAt),
											span.tokens,
										),
									};
								}
								return {
									html,
									tokens: [...baseTokens, ...(projection?.tokens ?? [])],
								};
							});
						},
					);
				});
			}
			case 'branch': {
				anchors.push(anchorRecord(idPrefix, context.chunkId, slot, slot.branchSiteId));
				if (!input.selectBranchArm)
					throw new Error(
						`MARKLESS_SSR_DATA_BRANCH_SELECTOR_MISSING: ${slot.branchSiteId}`,
					);
				return marklessThen(input.selectBranchArm(slot, context), (arm) => {
					const armChunkId = slot.armTemplateIds[arm];
					// An arm decides WHETHER its body renders, never which row it is inside.
					return marklessThen(
						armChunkId
							? renderChunk(armChunkId, {
									...context,
									item: context.repeatItem,
									index: context.repeatIndex,
									key: context.repeatKey,
									freshInstances:
										context.freshInstances ||
										slot.branchSiteId === input.freshBranchSiteId,
								})
							: ({ html: '', tokens: [] } as RenderedPart),
						(body): RenderedPart => {
							releaseSkippedProjections(
								slot.armTemplateIds.filter((_, index) => index !== arm),
								context,
							);
							const id = `${idPrefix}${slot.branchSiteId}`;
							const marker = input.renderData.branches?.some(
								(branch) =>
									branch.branchSiteId === slot.branchSiteId &&
									branch.asyncBoundaryId !== undefined,
							)
								? 'arm-branch'
								: 'branch';
							return {
								html: `<!--markless:${marker}:${id}-->${body.html}<!--/markless:${marker}:${id}-->`,
								tokens: [
									commentToken(marker, id, 'start', body.html, arm),
									...body.tokens,
									commentToken(marker, id, 'end'),
								],
							};
						},
					);
				});
			}
			case 'repeat': {
				anchors.push(anchorRecord(idPrefix, context.chunkId, slot, slot.repeatId));
				const record = input.renderData.repeats.find(
					(candidate) => candidate.repeatId === slot.repeatId,
				);
				return marklessThen(
					input.repeatItems
						? input.repeatItems(slot, context)
						: record?.collectionGraphNodeId
							? input.read(
									{
										kind: 'graph-read',
										graphNodeId: record.collectionGraphNodeId,
										path: record.collectionPath ?? [],
									},
									context,
								)
							: record?.collectionSource
								? input.read(
										{
											kind: 'authored-expression',
											source: record.collectionSource,
										},
										context,
									)
								: [],
					(collection): Awaitable<RenderedPart> => {
						const items = Array.isArray(collection)
							? collection
							: typeof (collection as Iterable<unknown> | null)?.[Symbol.iterator] === 'function'
								? [...(collection as Iterable<unknown>)]
								: [];
						if (items.length === 0)
							return slot.emptyTemplateId
								? renderChunk(slot.emptyTemplateId, {
										enclosingBoundaryIds: context.enclosingBoundaryIds,
										freshInstances: context.freshInstances,
									})
								: { html: slot.textBeside === 'around' ? '<!---->' : '', tokens: [] };
						const keyPath = record?.keyPath;
						// `key row` reads the item itself, so an empty path is still a key.
						const keyed = record?.itemKey === true || (keyPath?.length ?? 0) > 0;
						// Started in row order, exactly as the `Promise.all` spelling started
						// them; a row that never waits simply finishes where it started.
						const started = items.map((item, index) =>
							renderChunk(slot.rowTemplateId, {
								item,
								index,
								repeatId: slot.repeatId,
								repeatOuter: context.repeatId === undefined ? undefined : context,
								// Rows mint fresh item/index but must not drop the seed map the
								// way branch and async keep it: a part's pre-row write rides here.
								sharedSeeds: context.sharedSeeds,
								enclosingBoundaryIds: context.enclosingBoundaryIds,
								freshInstances: context.freshInstances,
								...(keyed
									? { key: readValuePath(item, keyPath ?? []) }
									: (typeof __MARKLESS_JOINED_KEYS__ === 'undefined' || __MARKLESS_JOINED_KEYS__) && record?.keyParts
										? { key: record.keyParts.map((p) => (typeof p == 'string' ? p : `${readValuePath(item, p)}`)).join('') }
										: {}),
							}),
						);
						return marklessThen(
							started.some(marklessIsThenable)
								? Promise.all(started)
								: (started as ReadonlyArray<RenderedPart>),
							(rows): RenderedPart => ({
								html: rows
									.map((row) =>
										record?.rowRange
											? `<!--${PROTOCOL_ROW_COMMENT}-->${row.html}<!--/${PROTOCOL_ROW_COMMENT}-->`
											: row.html,
									)
									.join(''),
								tokens: rows.flatMap((row) => row.tokens),
							}),
						);
					},
				);
			}
			case 'async': {
				// Each keyed row's @try is its own boundary, so its anchor carries the row it renders in.
				const rows = input.rowSegment?.(context) ?? '';
				anchors.push(anchorRecord(idPrefix, context.chunkId, slot, rows + slot.boundaryId));
				const boundary = input.renderData.boundaries.find(
					(candidate) => candidate.boundaryId === slot.boundaryId,
				);
				if (!boundary)
					throw new Error(`MARKLESS_SSR_DATA_BOUNDARY_MISSING: ${slot.boundaryId}`);
				const protocolBoundary = input.view?.asyncBoundaries.find(
					(candidate) => candidate.id === slot.boundaryId,
				);
				return marklessThen(
					input.selectAsyncArm
						? input.selectAsyncArm(slot, context)
						: (protocolBoundary?.initiallyServedArm ?? boundary.initiallyServedArm),
					(selected) => {
						const arm = typeof selected === 'number' ? selected : selected.arm;
						const armChunkId = servedArmChunk(arm, slot.armTemplateIds);
						return marklessThen(
							armChunkId
								? renderChunk(armChunkId, {
										...context,
										item: context.repeatItem,
										index: context.repeatIndex,
										key: context.repeatKey,
										enclosingBoundaryIds: [
											...(context.enclosingBoundaryIds ?? []),
											slot.boundaryId,
										],
										...(typeof selected === 'number'
											? {}
											: { asyncError: selected.error }),
									})
								: ({ html: '', tokens: [] } as RenderedPart),
							(body): RenderedPart => {
								releaseSkippedProjections(
									Object.values(slot.armTemplateIds).filter((chunkId) => chunkId !== armChunkId),
									context,
									true,
								);
								const id = `${idPrefix}${rows}${slot.boundaryId}`;
								return {
									html: `<!--markless:async:${id}-->${body.html}<!--/markless:async:${id}-->`,
									tokens: [
										commentToken('async', id, 'start', body.html, arm, rows ? idPrefix + slot.boundaryId : undefined),
										...body.tokens,
										commentToken('async', id, 'end'),
									],
								};
							},
						);
					},
				);
			}
			case 'dynamic-host': {
				anchors.push(anchorRecord(idPrefix, context.chunkId, slot, slot.hostNodeId));
				return marklessThen(
					input.read(slot.tag, context),
					(tagValue): Awaitable<RenderedPart> => {
						const tag = dynamicTag(tagValue);
						if (tag === null) return { html: '', tokens: [] };
						const hostNodeId = `${idPrefix}${context.hostSegment ?? ''}${slot.hostNodeId}`;
						locators.push({
							chunkId: `${idPrefix}${context.chunkId}`,
							hostNodeId,
							tagName: tag,
							coordinate: slot.coordinate,
						});
						let attributes = '';
						for (const [name, value] of Object.entries(slot.staticAttributes))
							attributes += renderAttribute(name, value);
						const place = (
							attribute: (typeof slot.attributeSlots)[number],
							value: unknown,
						) => {
							attributes +=
								attribute.kind === 'attribute'
									? renderAttribute(attribute.name, value)
									: renderSpreadAttributes(value, attribute.excludeNames, input.attributeName);
						};
						const walkAttributes = (from: number): Awaitable<void> => {
							for (let index = from; index < slot.attributeSlots.length; index++) {
								const attribute = slot.attributeSlots[index]!;
								const value = input.read(attribute.residue, context);
								if (marklessIsThenable(value)) {
									const next = index + 1;
									return value.then((settled) => {
										place(attribute, settled);
										return walkAttributes(next);
									});
								}
								place(attribute, value);
							}
							return undefined;
						};
						return marklessThen(walkAttributes(0), () =>
							marklessThen(
								// A dynamic host picks the tag around its children, never their row.
								renderChunk(slot.childChunkId, {
									...context,
									item: context.repeatItem,
									index: context.repeatIndex,
									key: context.repeatKey,
								}),
								(body): RenderedPart => ({
									html: `<${tag}${attributes}>${body.html}</${tag}>`,
									tokens: [
										{ kind: 'element', hostNodeId, tagName: tag },
										...body.tokens,
									],
								}),
							),
						);
					},
				);
			}
		}
	}
}

/**
 * What the widget ROOT edge reads: every seed its parts wrote, plus the plain
 * fallback instance token of the widget it was PLACED IN, so a handle of a
 * family this root does not root still names the enclosing instance. Placed in
 * nothing, it keeps the instance it started itself.
 */
function rootEdgeSeeds(
	childSeeds: ReadonlyMap<string, unknown>,
	inherited: ReadonlyMap<string, unknown> | undefined,
): ReadonlyMap<string, unknown> {
	// Only the plain key: a per-definition key is written solely for a family the
	// child roots, and that root's own element must mint from its own token.
	let restored: Map<string, unknown> | undefined;
	for (const [key, enclosing] of inherited ?? []) {
		if (key !== MARKLESS_WIDGET_INSTANCE_KEY) continue;
		if (enclosing === undefined || enclosing === childSeeds.get(key)) continue;
		(restored ??= new Map(childSeeds)).set(key, enclosing);
	}
	return restored ?? childSeeds;
}

function commentToken(
	anchorKind: 'branch' | 'async' | 'arm-branch',
	anchorId: string,
	edge: 'start' | 'end',
	anchorHtml?: string,
	arm?: number,
	site?: string,
): StructureToken {
	return {
		kind: 'comment',
		anchorKind,
		anchorId,
		edge,
		...(anchorHtml === undefined ? {} : { anchorHtml }),
		arm,
		site,
	};
}

function readValuePath(value: unknown, path: ReadonlyArray<string>): unknown {
	let current = value;
	for (const segment of path) {
		if (current === null || current === undefined) return undefined;
		current = (current as Record<string, unknown>)[segment];
	}
	return current;
}

// An element no record addresses: counted for DOM order, never located.
const INERT_ELEMENT_TOKEN: StructureToken = { kind: 'element', hostNodeId: '', tagName: '' };

function materializeStructure(tokens: ReadonlyArray<StructureToken>): SsrDataStructure {
	const locators: Array<SsrDataStructure['locators'][number]> = [];
	let elementCount = 0;
	const starts = new Map<
		string,
		{ readonly comment: number; readonly element: number; readonly html: string; readonly arm?: number; readonly site?: string }
	>();
	const anchors: Array<SsrDataStructure['anchors'][number]> = [];
	const open: string[] = [];
	let commentIndex = 0;
	for (const token of tokens) {
		if (token.kind === 'element') {
			if (token.hostNodeId)
				locators.push({
					hostNodeId: token.hostNodeId,
					tagName: token.tagName,
					index: elementCount,
				});
			elementCount++;
			continue;
		}
		// Arm-branch comments live in their owning boundary's local census.
		// Page-level anchor indexes deliberately do not count them.
		if (token.edge === 'start') {
			starts.set(token.anchorId, {
				comment: commentIndex,
				element: elementCount,
				html: token.anchorHtml ?? '',
				arm: token.arm,
				site: token.site,
			});
			open.push(token.anchorId);
		} else {
			open.pop();
			const start = starts.get(token.anchorId);
			if (!start)
				throw new Error(`MARKLESS_SSR_DATA_ANCHOR_START_MISSING: ${token.anchorId}`);
			anchors.push({
				kind: token.anchorKind,
				id: token.anchorId,
				startIndex: start.comment,
				endIndex: commentIndex,
				elementStart: start.element,
				elementEnd: elementCount,
				html: start.html,
				arm: start.arm,
				outer: open.at(-1),
				site: start.site,
			});
		}
		if (token.anchorKind !== 'arm-branch') commentIndex++;
	}
	return { locators, anchors, elementCount };
}

export type SsrHtmlComparison =
	| { readonly equal: true }
	| {
			readonly equal: false;
			readonly expected: string;
			readonly actual: string;
			readonly firstDifference: number;
	  };

export function compareSsrHtml(expected: string, actual: string): SsrHtmlComparison {
	if (expected === actual) return { equal: true };
	let firstDifference = 0;
	while (
		firstDifference < expected.length &&
		firstDifference < actual.length &&
		expected[firstDifference] === actual[firstDifference]
	)
		firstDifference++;
	return { equal: false, expected, actual, firstDifference };
}

function anchorRecord(
	idPrefix: string,
	chunkId: string,
	slot: Extract<
		SsrDataSlot,
		{ readonly kind: 'branch' | 'repeat' | 'async' | 'child-component' | 'dynamic-host' }
	>,
	id: string,
): SsrDataCoordinates['anchors'][number] {
	return {
		chunkId: `${idPrefix}${chunkId}`,
		kind: slot.kind,
		id: `${idPrefix}${id}`,
		coordinate: slot.coordinate,
	};
}

function withoutSlotMarker(
	staticText: string,
	staticIndex: number,
	slots: ReadonlyArray<SsrDataSlot>,
): string {
	if (slots.every((slot) => slot.kind === 'attribute')) return staticText;
	const marker = `<!--markless-slot:${staticIndex}-->`;
	return staticText.endsWith(marker) ? staticText.slice(0, -marker.length) : staticText;
}

function servedArmChunk(
	arm: number,
	chunks: Readonly<{ readonly try: string; readonly pending?: string; readonly catch?: string }>,
): string | undefined {
	if (arm === ASYNC_BOUNDARY_ARM.try) return chunks.try;
	if (arm === ASYNC_BOUNDARY_ARM.pending) return chunks.pending;
	if (arm === ASYNC_BOUNDARY_ARM.catch) return chunks.catch;
	throw new Error(`MARKLESS_SSR_DATA_SERVED_ARM_INVALID: ${String(arm)}`);
}

function dynamicTag(value: unknown): string | null {
	if (value === null || value === undefined || value === false || value === '') return null;
	const tag = String(value);
	if (!/^[a-zA-Z][a-zA-Z0-9:_.-]*$/.test(tag))
		throw new Error(`MARKLESS_DYNAMIC_TAG_INVALID: ${tag}`);
	return tag;
}

// A deferred count answers after the page has composed, so an attribute
// standing on one defers WHOLE: for a boolean, presence is the value.
function renderAttribute(name: string, value: unknown): string {
	if (typeof value === 'string' && value.startsWith(MARKLESS_DEFERRED_COUNT_OPEN))
		return (
			value.slice(0, -1) + MARKLESS_DEFERRED_COUNT_NAME + name + MARKLESS_DEFERRED_COUNT_CLOSE
		);
	const text = marklessAttributeValue(name, value);
	return text === null ? '' : ` ${name}="${escapeHtml(text)}"`;
}

function renderSpreadAttributes(
	value: unknown,
	excludeNames: ReadonlyArray<string> = [],
	attributeName?: (name: string) => string,
): string {
	if (!value || typeof value !== 'object') return '';
	let html = '';
	for (const [key, attribute] of Object.entries(value)) {
		const name = attributeName?.(key) ?? key;
		if (excludeNames.includes(name)) continue;
		// `__markless` is the framework's own reserved prefix for the channels a
		// parent arranges with a child; none of them is an attribute anyone wrote.
		if (
			!/^[A-Za-z_][\w.:-]*$/.test(name) ||
			/^on[A-Z]/.test(name) ||
			name.startsWith('__markless') ||
			name === 'attach' ||
			name === 'el' ||
			name === 'children'
		)
			continue;
		html += renderAttribute(name, attribute);
	}
	return html;
}


const MARKUP_CHARACTER = /[&<>"]/;
const MARKUP_ENTITY: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

function escapeHtml(value: string, inStyle?: boolean): string {
	if (inStyle) return value.replace(/<(?=[a-z/!?])/gi, '\\3c ');
	return MARKUP_CHARACTER.test(value) ? value.replace(/[&<>"]/g, (character) => MARKUP_ENTITY[character]!) : value;
}

function comparePath(left: ReadonlyArray<number>, right: ReadonlyArray<number>): number {
	for (let index = 0; index < Math.min(left.length, right.length); index++) {
		const difference = left[index]! - right[index]!;
		if (difference !== 0) return difference;
	}
	return left.length - right.length;
}
