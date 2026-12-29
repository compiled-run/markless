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
import { marklessSsrServeComputed } from './state-payload.ts';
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

type SettableCell = {
	readonly graphNodeId: string;
	readonly [SET_BY_COMPONENT]?: { readonly value: unknown };
};
type ComputedRecord = NonNullable<ComposeStateDraft['computed']>[number];
type ServedAgain = {
	readonly [SERVE_AGAIN]?: (
		record: ComputedRecord,
		set: ReadonlyMap<string, unknown>,
	) => ComputedRecord;
};

// No serializer sees a symbol key, so both stay on the server.
/** On a shared cell whose value a component's body set, that value. */
const SET_BY_COMPONENT = Symbol.for('markless.set-by-component');
/** On a served shared computed, how to serve it from the values components set. */
const SERVE_AGAIN = Symbol.for('markless.serve-again');

export function marklessSetByComponent(
	state: { readonly cells?: ReadonlyArray<SettableCell> },
	graphNodeId: string,
	value: unknown,
): void {
	const cell = state.cells?.find((candidate) => candidate.graphNodeId === graphNodeId);
	if (cell) Object.assign(cell, { [SET_BY_COMPONENT]: { value } });
}

export function marklessSsrServeAgain(
	state: ComposeStateDraft,
	values: ReadonlyMap<string, unknown>,
	graphNodeIds: ReadonlyArray<string>,
	ifDurable: ReadonlyArray<string>,
	workOut: (values: Map<string, unknown>) => void,
): void {
	const workedOut = new WeakMap<ReadonlyMap<string, unknown>, ReadonlyMap<string, unknown>>();
	const valuesAfter = (set: ReadonlyMap<string, unknown>) => {
		const known = workedOut.get(set);
		if (known) return known;
		const next = new Map([...values, ...set]);
		workOut(next);
		workedOut.set(set, next);
		return next;
	};
	const again = (record: ComputedRecord, set: ReadonlyMap<string, unknown>) => {
		const { value: _before, ...unserved } = record as ComputedRecord & {
			readonly value?: unknown;
		};
		const served = { computed: [unserved] };
		marklessSsrServeComputed(served, valuesAfter(set), [record.graphNodeId], ifDurable);
		return served.computed[0]!;
	};
	state.computed = state.computed?.map((record) =>
		graphNodeIds.includes(record.graphNodeId) ? { ...record, [SERVE_AGAIN]: again } : record,
	);
}

// A shared() value a component set is the page's value, and what is worked out from it follows, wherever a copy that starts from the factory stands.
function marklessKeepSetCells(states: ReadonlyArray<ComposeStateDraft>): void {
	const set = new Map<string, unknown>();
	for (const cell of states.flatMap((state): ReadonlyArray<SettableCell> => state.cells ?? [])) {
		const own = cell[SET_BY_COMPONENT];
		if (own && !set.has(cell.graphNodeId)) set.set(cell.graphNodeId, own.value);
	}
	if (set.size === 0) return;
	for (const state of states) {
		state.cells = state.cells?.filter(
			(cell: SettableCell) => cell[SET_BY_COMPONENT] || !set.has(cell.graphNodeId),
		);
		state.computed = state.computed?.map(
			(record: ComputedRecord & ServedAgain) => record[SERVE_AGAIN]?.(record, set) ?? record,
		);
	}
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
