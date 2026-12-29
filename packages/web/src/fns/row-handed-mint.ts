import type { RuntimeGraph } from '@markless/runtime';
import type { ResumeDomElement, ResumeDomNode, ResumeKeyedRepeatRecord, ResumeRenderDataThunk, ResumeRowRoot } from '../resume-types.ts';
import { marklessIsThenable, marklessThen, marklessWalk, type Awaitable } from '../ssr-data/awaitable.ts';
import { readKeyedRepeatCollection } from '../resume-keyed-repeats.ts';
import { protocolInstancePath, PROTOCOL_PROPS_GRAPH_NODE_ID as PROPS } from '../../../serializer/src/protocol/constants.ts';
import { handedRows, type HandedRow } from './handed-rows.ts';
import { marklessTellUnchanged } from './hands-back.ts';
import { marklessNumberHeld } from './number-field.ts';
import {
	enclosingWidgetsFor,
	liveChildNodes,
	parsedRow,
	renderComponentRow,
	rowElements,
	rowKeyOf,
	rowUpdates,
	settledSymbol,
	type ParsedRow,
	type RenderedComponentRow,
	type RowComponentMintApi,
	type RowComponentMintHost,
} from './row-component-mint.ts';
import { rowRangeNodes } from './served-row-ranges.ts';

type Field = ResumeDomElement & { value?: unknown; checked?: unknown; hasAttribute?(name: string): boolean };

type Live = ReadonlyMap<unknown, ResumeRowRoot>;

const holds = (row: ResumeRowRoot, field: ResumeDomElement): boolean =>
	(row.nodeType === 1 ? [row] : rowRangeNodes(row)).some((node) => (node as Node).contains(field as Node));

/** The page's row mint, for a page where a row's callback may refuse what its component has already changed: with what a pass of the list writes, the component of such a row takes its props again. */
export function marklessRowHandedMint<Mint extends Partial<RowComponentMintApi>>(
	mint: Mint,
	renderData: ResumeRenderDataThunk | undefined,
	graph: RuntimeGraph | undefined,
	host: RowComponentMintHost | undefined,
): Mint {
	if (!mint.rows || !renderData || !graph || !host) return mint;
	const drawRows = mint.rows;
	const pageData = settledSymbol(renderData);
	const handRow = (repeat: ResumeKeyedRepeatRecord, parent: ResumeDomElement, live: Live, field: ResumeDomElement, handed: HandedRow): Awaitable<void> => {
		const row = [...live].find(([, root]) => holds(root, field));
		if (!row && (field as Node).isConnected) return undefined;
		handedRows.delete(field);
		if (!row) return undefined;
		const [rowKey, root] = row;
		const items = readKeyedRepeatCollection(graph, repeat);
		const rowIndex = items.findIndex((item) => Object.is(rowKeyOf(item, repeat), rowKey));
		if (rowIndex < 0) return undefined;
		return marklessThen(pageData('') as ReturnType<ResumeRenderDataThunk>, (surface) =>
			marklessThen(enclosingWidgetsFor(graph, repeat, parent, host.elementsByHostId, surface), (enclosing) => {
				const input = { surface, parent, repeat, item: items[rowIndex], rowKey, rowIndex, graph, enclosing, loadSymbol: settledSymbol(host.runtimeInput.loadSymbol), registration: host };
				return marklessThen(renderComponentRow(input), (after) => {
					// Another change was refused, or taken, while this was drawn, and brings a pass of its own.
					if (handedRows.has(field) || live.get(rowKey) !== root) return;
					marklessHandAgain(handed, graph, after, () => [parsedRow(parent, repeat, after), liveChildNodes(parent, repeat, root, Infinity)], field, host.elementsByHostId);
				});
			}),
		);
	};
	// Only what is written last counts: the list may draw several times before it does.
	const rows: RowComponentMintApi['rows'] = (repeat, parent, live, ...rest) =>
		marklessThen(drawRows(repeat, parent, live, ...rest), (commit) =>
			repeat.rowComponent
				? () => {
						const committed = commit();
						const due = [...handedRows].filter(([, { itemName }]) => itemName === repeat.itemName);
						const handedBack = marklessWalk(due.length, (at) => handRow(repeat, parent, live, ...due[at]!));
						return marklessIsThenable(handedBack) ? committed.then(() => handedBack) : committed;
					}
				: commit,
		);
	return { ...mint, rows };
}

type Hosts = ReadonlyMap<string, ResumeDomElement>;
type DrawnAndLive = () => readonly [ParsedRow, ReadonlyArray<ResumeDomNode>];

/** Writes what the handed props fill in a component once more, from the row as it is drawn now: the copies it made, and the edited field where it shows a prop itself. */
export function marklessHandAgain(handed: HandedRow, graph: RuntimeGraph, after: RenderedComponentRow, nodes: DrawnAndLive, edited: ResumeDomElement, hosts?: Hosts): void {
	copiesAgain(handed, graph, after);
	shownAgain(handed, graph, after, nodes, edited, hosts);
}

function copiesAgain({ instance: at, copies }: HandedRow, graph: RuntimeGraph, { rowSegment, rendered }: RenderedComponentRow): void {
	for (const { instance, field } of copies) {
		const [graphNodeId, ...path] = field;
		const inside = rowSegment + at + instance;
		// The component shares the state of the nearest one around it.
		let nearest: (typeof rendered.state.cells)[number] | undefined;
		for (const cell of rendered.state.cells) {
			const place = protocolInstancePath(cell.graphNodeId);
			if (inside.startsWith(place) && cell.graphNodeId.slice(place.length) === graphNodeId && cell.graphNodeId.length > (nearest?.graphNodeId.length ?? 0)) nearest = cell;
		}
		if (!nearest || graph.read(nearest.graphNodeId, []) === undefined) continue;
		const value = path.reduce<unknown>((held, name) => Object(held)[name], (nearest as { readonly directValue?: unknown }).directValue);
		if (!Object.is(graph.read(nearest.graphNodeId, path), value)) graph.write({ graphNodeId: nearest.graphNodeId, path, value });
	}
}

/** A field that shows such a prop itself holds what was typed, and nothing it reads has changed. */
function shownAgain({ instance, props, typed }: HandedRow, graph: RuntimeGraph, { rowSegment, rendered }: RenderedComponentRow, nodes: DrawnAndLive, edited: Field, hosts?: Hosts): void {
	const cellId = rowSegment + instance + PROPS;
	const { computed } = rendered.state;
	const follows = ({ graphNodeId, path }: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> }): boolean =>
		graphNodeId === cellId
			? path[0] === undefined || props.includes(path[0])
			: !!computed.find((node) => node.graphNodeId === graphNodeId)?.dependencies?.some(follows);
	const show = (name: 'value' | 'checked', value: unknown) => {
		// What the visitor has typed since brings a pass of its own.
		if (typed && typed[name] !== edited[name]) return;
		if (name === 'checked' || !marklessNumberHeld(edited, value)) edited[name] = value;
	};
	const told = graph.read(cellId, []) !== undefined;
	const following = told ? computed.filter(({ dependencies }) => dependencies?.some(follows)).map(({ graphNodeId }) => [graphNodeId]) : [];
	const settled = told && marklessTellUnchanged(graph, following);
	if (told) for (const name of props) graph.changed({ graphNodeId: cellId, path: [name] });
	const [drawn, live] = nodes();
	const elements = rowElements(live);
	// Where a block is open in only one of the two, a place in the row says nothing.
	const drawnField = drawn.elements.length === elements.length ? drawn.elements[elements.indexOf(edited)] : undefined;
	const updates = rowUpdates(drawn).flatMap(([element, update]) =>
		element && (hosts?.get(update.hostNodeId) === edited || element === drawnField) ? [[element as Field, update as ShownProperty] as const] : [],
	);
	const field = updates[0]?.[0] ?? (drawnField as Field | undefined);
	if (field?.tagName !== edited.tagName) return;
	for (const name of ['value', 'checked'] as const) {
		const update = updates.find(([, { graphNodeId, path = [], target }]) => target?.kind === 'property' && target.name === name && follows({ graphNodeId, path }))?.[1];
		// A component with state shows what it works out with that state. On a served page its own paint is held while the page's queue still counts the event as unread.
		if (settled && update) void settled.then(() => show(name, graph.read(update.graphNodeId, update.path)));
		// A component without state is served without its props, and its blocks' fields have no update at all: such a field stands as it is drawn.
		else if (update || (!updates.length && field.hasAttribute!(name))) show(name, field[name]);
	}
}

type ShownProperty = { readonly graphNodeId: string; readonly path?: ReadonlyArray<string>; readonly target?: { readonly kind: string; readonly name?: string } };
