// Only compiled server modules import this file: kept apart, no page downloads it.
import { serializeGraphValue, valueAlongPaths } from '@markless/serializer';
import { marklessLiveBoundGraphRoute } from './bound-symbol.ts';
import { marklessCarryWidgetRegistry, marklessComposeState } from './composition.ts';
import type {
	ComposeChild,
	ComposeGraphProps,
	ComposeStateDraft,
	ComposeStateNode,
} from './composition.ts';
import { marklessSsrSpreadProps, type SsrRenderContext } from './ssr.ts';
import { marklessSerializeGraphValue } from './state-serialize.ts';

// What a served prop bag keeps once its composer's routes carry its keys: only a server render body seeds one and composes it here.
const marklessRoutedPropCells = new WeakMap<
	object,
	(graphProps: ComposeGraphProps) => ReadonlyArray<ComposeStateNode>
>();

export function marklessSsrComposeState<T extends ComposeStateDraft>(
	state: T,
	children: ReadonlyArray<ComposeChild>,
) {
	for (const child of children) {
		const childState = child.output?.state;
		if (childState?.cells)
			childState.cells = childState.cells.flatMap(
				(cell) => marklessRoutedPropCells.get(cell)?.(child.graphProps) ?? [cell],
			);
	}
	marklessKeepSetCells([state, ...children.flatMap((child) => child.output?.state ?? [])]);
	const composed = marklessComposeState(state, children);
	return marklessCarryWidgetRegistry(composed, {
		...composed,
		computed: marklessMergedAsyncRecords(composed.computed ?? []),
	});
}

type SettableCell = { readonly graphNodeId: string; [SET_BY_COMPONENT]?: true };

/** Marks a shared cell whose value a component's body set; no serializer sees a symbol key. */
const SET_BY_COMPONENT = Symbol.for('markless.set-by-component');

export function marklessSetByComponent(
	state: { readonly cells?: ReadonlyArray<SettableCell> },
	graphNodeId: string,
): void {
	const cell = state.cells?.find((candidate) => candidate.graphNodeId === graphNodeId);
	if (cell) cell[SET_BY_COMPONENT] = true;
}

// A shared() value a component set is the page's value, wherever a copy that still starts from the factory stands.
function marklessKeepSetCells(states: ReadonlyArray<ComposeStateDraft>): void {
	const isSet = (cell: SettableCell) => cell[SET_BY_COMPONENT] === true;
	const set = new Set(
		states.flatMap((state) =>
			(state.cells ?? []).filter(isSet).map((cell) => cell.graphNodeId),
		),
	);
	if (set.size === 0) return;
	for (const state of states)
		state.cells = state.cells?.filter((cell) => isSet(cell) || !set.has(cell.graphNodeId));
}

// Every component showing a shared() async value carries its record; the one that ran it holds the answer.
function marklessMergedAsyncRecords(
	computed: NonNullable<ComposeStateDraft['computed']>,
): NonNullable<ComposeStateDraft['computed']> {
	const answers = new Map(
		computed.flatMap((record) =>
			record.async === true && record.snapshot
				? [[record.graphNodeId, record.snapshot] as const]
				: [],
		),
	);
	const placed = new Set<string>();
	return computed.flatMap((record) => {
		if (record.async !== true) return [record];
		if (placed.has(record.graphNodeId)) return [];
		placed.add(record.graphNodeId);
		const snapshot = answers.get(record.graphNodeId);
		return [snapshot ? { ...record, snapshot } : record];
	});
}

// An arm rebuild and a resume-time derive read their props back out of the
// graph, which a CSR mount seeds and a served page must carry; `keys` narrows
// the bag, null means a lone prop. A `deriveKeys` property is one only a derive
// reads, carried when the serializer encodes it, with only the `derivePaths` its
// derives read; `scalarKeys` is projected children, whose markup the served HTML
// already holds. Any key is dropped when the composer routes it from its own
// graph, so a copy never ships it twice.
export function marklessSsrSeedPropCells(
	state: ComposeStateDraft,
	props: Readonly<Record<string, unknown>> | undefined,
	cells: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly keys: ReadonlyArray<string> | null;
		readonly scalarKeys?: ReadonlyArray<string>;
		readonly deriveKeys?: ReadonlyArray<string>;
		readonly derivePaths?: Readonly<Record<string, ReadonlyArray<ReadonlyArray<string>>>>;
		readonly rowKeys?: ReadonlyArray<string>;
		readonly restWithout?: ReadonlyArray<string>;
	}>,
	renderContext?: Pick<SsrRenderContext, 'prerenderSettle'>,
) {
	const seeded = cells.flatMap((cell) => {
		const name = cell.graphNodeId.slice('prop:'.length);
		const derived = new Map<string, unknown>();
		const spread = cell.restWithout
			? Object.keys(marklessSsrSpreadProps(props, cell.restWithout))
			: [];
		for (const key of new Set([...(cell.deriveKeys ?? []), ...spread])) {
			const raw = props?.[key];
			const paths =
				!spread.includes(key) && cell.derivePaths && Object.hasOwn(cell.derivePaths, key)
					? cell.derivePaths[key]
					: undefined;
			const value = paths ? valueAlongPaths(raw, paths) : raw;
			// A forced-arm probe hands structured props over as placeholders, not data.
			if (
				marklessIsScalarProp(raw) ||
				(raw !== undefined &&
					!renderContext?.prerenderSettle &&
					serializeGraphValue(value).ok)
			)
				derived.set(key, value);
		}
		const valueOf = (key: string) => (derived.has(key) ? derived.get(key) : props?.[key]);
		const present = [
			...(cell.keys ?? []).filter((key) => props?.[key] !== undefined),
			...(cell.scalarKeys ?? []).filter((key) => marklessIsScalarProp(props?.[key])),
			...derived.keys(),
			...(cell.rowKeys ?? []).filter((key) => props?.[key] !== undefined),
		];
		if (cell.keys ? present.length === 0 : props?.[name] === undefined) return [];
		const value = cell.keys
			? Object.fromEntries(present.map((key) => [key, valueOf(key)]))
			: props?.[name];
		const seededCell = {
			graphNodeId: cell.graphNodeId,
			name,
			valueKind: marklessSsrValueKind(value),
			value: marklessSerializeGraphValue(value, { graphNodeId: cell.graphNodeId, name }),
		};
		if (cell.keys && cell.graphNodeId === 'prop:props')
			// Every browser read of a live-routed prop follows the route to the composer's node, so that key leaves this copy.
			marklessRoutedPropCells.set(seededCell, (graphProps) => {
				// A row reads its key back from this cell whatever routes it, so only other keys leave.
				const kept = Object.fromEntries(
					present.flatMap((key) =>
						!cell.rowKeys?.includes(key) &&
						marklessLiveBoundGraphRoute(graphProps?.find((prop) => prop.name === key))
							? []
							: [[key, valueOf(key)]],
					),
				);
				return Object.keys(kept).length
					? [
							{
								...seededCell,
								valueKind: marklessSsrValueKind(kept),
								value: marklessSerializeGraphValue(kept, seededCell),
							},
						]
					: [];
			});
		return [seededCell];
	});
	if (seeded.length === 0) return state;
	return marklessCarryWidgetRegistry(state, {
		...state,
		cells: [...(state.cells ?? []), ...seeded],
	});
}

function marklessIsScalarProp(value: unknown) {
	return (
		value !== undefined &&
		(value === null || (typeof value !== 'object' && typeof value !== 'function'))
	);
}

function marklessSsrValueKind(value: unknown) {
	if (Array.isArray(value)) return 'array' as const;
	if (value !== null && typeof value === 'object') return 'object' as const;
	return 'scalar' as const;
}
