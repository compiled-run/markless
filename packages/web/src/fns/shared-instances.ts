// The browser half of shared(): one instance per document (spec 03, "Where an instance lives").
import type { ProtocolStatePayload } from '@markless/serializer/protocol';
import { setDataField } from '../../../serializer/src/value-own-field.ts';
import type { RuntimeGraph } from '@markless/runtime';
import {
	PROTOCOL_SHARED_INSTANCES_PROPERTY,
	PROTOCOL_SHARED_INSTANCES_VERSION,
	type ProtocolSharedInstance,
	type ProtocolSharedInstances,
} from '../../../serializer/src/protocol-shared-instances.ts';
import type { RuntimePayloadType } from '../../../serializer/src/protocol-client.ts';
import { decodeProtocolPayloadLists } from '../../../serializer/src/protocol-record-templates.ts';
import { RESUME_MODULE_ATTRIBUTE } from './container-region.ts';
import { decodeServedComputedValues, decodeStateCells } from '../payload-graph-construct.ts';


type Definition = NonNullable<ProtocolStatePayload['sharedDefinitions']>[number];
export type Cell = { readonly graphNodeId: string; readonly value: unknown; readonly readInitializer?: () => unknown };
type Host = Record<string, unknown> & {
	readonly ownerDocument?: object | null;
	readonly isConnected?: boolean;
	__mL?: object;
	__marklessDelegatedDispatch?: boolean | string;
};
// Method syntax: each version's resume module types its own input.
type ResumeModule = { resumeContainerEvent(input: { readonly root: object; readonly event: 0 }): unknown };
export type Places = { readonly document: object | null | undefined; readonly container: object | null | undefined };
type Bound = {
	readonly instance: ProtocolSharedInstance;
	readonly definition: Definition;
	readonly cellIds: ReadonlyArray<string>;
};

type DormantRoot = Host & {
	readonly querySelector: (selector: string) => {
		readonly textContent: string | null;
		getAttribute(name: string): string | null;
	} | null;
	__mResume?: Promise<ResumeModule>;
};
const STATE_SCRIPT: RuntimePayloadType = 'markless/state';
const reconcileReads = new WeakMap<RuntimeGraph, ReadonlyArray<string>>();
const reported = new WeakMap<object, Set<string>>();

/**
 * A cell whose served value differs from the live one starts at the served value and
 * takes the live one on first read, so that read reconciles every binding as a write does.
 */
export function bindSharedCells(
	root: object,
	state: ProtocolStatePayload,
	cells: ReadonlyArray<Cell>,
): { readonly cells: Cell[]; readonly connect: (graph: RuntimeGraph) => void } {
	const host = root as Host;
	const places = placesOf(root);
	const { bound, differing } = bindDefinitions(places, state, cells, root, true);
	const live = new Map<string, ProtocolSharedInstance>();
	for (const binding of bound) for (const id of binding.cellIds) live.set(id, binding.instance);
	const next = cells.map((cell) => {
		const instance = differing.has(cell.graphNodeId) ? live.get(cell.graphNodeId) : undefined;
		return instance
			? { ...cell, readInitializer: () => cloneValue(instance.cells[cell.graphNodeId]) }
			: cell;
	});
	return {
		cells: next,
		connect: (graph) => {
			if (bound.length === 0) return;
			reconcileReads.set(graph, [...differing]);
			const agreed = new Map(cells.map((cell) => [cell.graphNodeId, cell.value]));
			for (const id of differing) agreed.set(id, live.get(id)!.cells[id]);
			connectGraph(host, graph, bound, agreed);
		},
	};
}

/**
 * Binds a runtime that started before any instance held values: the cells it `written` since are
 * published, the rest take what another container wrote. Shapes compare the served values.
 */
export async function bindRunningGraph(
	root: object,
	state: ProtocolStatePayload,
	graph: RuntimeGraph,
	written: ReadonlySet<string>,
): Promise<void> {
	const served = [
		...(await decodeStateCells(state)),
		...(await decodeServedComputedValues(state)),
	];
	const base = new Map(served.map((cell) => [cell.graphNodeId, cell.value]));
	await refuseServedDisagreement(placesOf(root), state, base, root);
	const { bound } = bindDefinitions(placesOf(root), state, served, root, true);
	const seeded = new Set((state.sharedSeeds ?? []).map((seed) => seed.graphNodeId));
	// A computed follows the cells this loop reconciles; writing its served value back would pin a stale derive.
	const derived = new Set(state.computed.map((computed) => computed.graphNodeId));
	const agreed = new Map<string, unknown>();
	const published: Array<[Bound, string]> = [];
	for (const binding of bound)
		for (const id of binding.cellIds) {
			const now = graph.read(id, []);
			agreed.set(id, now);
			if (written.has(id)) {
				// Another container may have written other fields while this one's binding loaded.
				const merged = mergeWrite(base.get(id), binding.instance.cells[id], now);
				if (!sameValue(merged, now))
					graph.write({ graphNodeId: id, value: cloneValue(merged) });
				agreed.set(id, merged);
				binding.instance.cells[id] = cloneValue(merged);
				published.push([binding, id]);
			} else if (!seeded.has(id) && !derived.has(id) && !sameValue(binding.instance.cells[id], now)) {
				agreed.set(id, binding.instance.cells[id]);
				graph.write({ graphNodeId: id, value: cloneValue(binding.instance.cells[id]) });
			}
		}
	connectGraph(root as Host, graph, bound, agreed);
	for (const [binding, id] of published)
		publish(root as Host, binding.instance, binding.definition, id);
}

// This container's changes since `base` laid over `theirs`, field by field where both are plain objects.
function mergeWrite(base: unknown, theirs: unknown, ours: unknown): unknown {
	if (sameValue(theirs, base)) return ours;
	if (!isPlain(base) || !isPlain(theirs) || !isPlain(ours) || Array.isArray(ours)) return ours;
	const merged: Record<string, unknown> = { ...(theirs as Record<string, unknown>) };
	const before = base as Record<string, unknown>;
	for (const [key, value] of Object.entries(ours as Record<string, unknown>))
		if (!sameValue(value, before[key]))
			setDataField(merged, key, mergeWrite(before[key], merged[key], value));
	return merged;
}

// Called once the runtime's bindings exist: the reads land the live values through them.
export function reconcileSharedCells(graph: RuntimeGraph): boolean {
	const reads = reconcileReads.get(graph);
	reconcileReads.delete(graph);
	for (const id of reads ?? []) graph.read(id, []);
	return !!reads?.length;
}

// A CSR mount has no resume module to wake it, so it listens until its runtime binds.
export function registerDormantContainer(
	root: object,
	state: ProtocolStatePayload,
	wake: () => void,
): void {
	const places = placesOf(root);
	let woke = false;
	const start = () => {
		if (!woke) wake();
		woke = true;
		return false;
	};
	for (const definition of liveDefinitions(state)) {
		if (instancesAt(places, definition)?.instances[definition.id]?.shape) return void start();
	}
	for (const definition of liveDefinitions(state)) {
		const store = instancesAt(places, definition, true)!;
		const instance = (store.instances[definition.id] ??= {
			shape: '',
			cells: {},
			listeners: [],
		});
		instance.listeners.push({ root, apply: start });
	}
}

// Wakes a container the way its own self-wake does, through its route's resume module.
export function wakeSharedContainer(root: object, module: ResumeModule): void {
	(root as Host).__marklessDelegatedDispatch = true;
	void Promise.resolve(module.resumeContainerEvent({ root, event: 0 })).catch((error) =>
		globalThis.reportError?.(error),
	);
}

export function bindDefinitions(
	places: Places,
	state: ProtocolStatePayload,
	cells: ReadonlyArray<Cell>,
	reportOn: object,
	create: boolean,
): { readonly bound: Bound[]; readonly differing: Set<string> } {
	const served = new Map(cells.map((cell) => [cell.graphNodeId, cell.value]));
	const seeded = new Set((state.sharedSeeds ?? []).map((seed) => seed.graphNodeId));
	const bound: Bound[] = [];
	const differing = new Set<string>();
	for (const definition of liveDefinitions(state)) {
		const cellIds = definition.graphNodeIds.filter((id) => served.has(id));
		if (cellIds.length === 0) continue;
		if (instancesAt(places, definition)?.refused?.[definition.id]?.includes(reportOn)) continue;
		const shape = cellIds
			.slice()
			.sort()
			.map((id) => `${id}=${shapeOf(served.get(id))}`)
			.join(';');
		const store = instancesAt(places, definition, create);
		if (!store) continue;
		let instance = store.instances[definition.id];
		if (instance && !instance.shape) {
			if (!create) continue;
			// Created by a container that only listens until its runtime binds.
			instance = store.instances[definition.id] = { ...instance, shape, cells: liveCells(cellIds, served) };
		} else if (!instance) {
			if (!create) continue;
			instance = store.instances[definition.id] = { shape, cells: liveCells(cellIds, served), listeners: [] };
		} else if (instance.shape !== shape) {
			reportShapeMismatch(reportOn, definition, instance.shape, shape);
			continue;
		}
		bound.push({ instance, definition, cellIds });
		for (const id of cellIds)
			if (!seeded.has(id) && Object.hasOwn(instance.cells, id) && !sameValue(instance.cells[id], served.get(id)))
				differing.add(id);
	}
	return { bound, differing };
}

/**
 * Before the first value of a definition moves, every container on the page shows what it was served. One served
 * other values than this one would read a value it never showed, so it keeps its own and both are reported.
 */
async function refuseServedDisagreement(
	places: Places,
	state: ProtocolStatePayload,
	served: ReadonlyMap<string, unknown>,
	root: object,
): Promise<void> {
	for (const definition of liveDefinitions(state)) {
		const store = instancesAt(places, definition);
		const instance = store?.instances[definition.id];
		if (!store || instance?.shape) continue;
		const others = new Set([...(store.dormant ?? []), ...(instance?.listeners ?? []).map((listener) => listener.root)]);
		others.delete(root);
		for (const other of others) {
			const theirs = servedStateOf(other);
			if (!theirs?.sharedDefinitions?.some((candidate) => candidate.id === definition.id)) continue;
			const values = new Map((await decodeStateCells(theirs)).map((cell) => [cell.graphNodeId, cell.value]));
			const compared = definition.graphNodeIds.filter((id) => served.has(id) && values.has(id));
			// Another shape is its own error, reported when that root binds.
			if (compared.some((id) => shapeOf(served.get(id)) !== shapeOf(values.get(id)))) continue;
			const differs = compared.find((id) => !sameValue(served.get(id), values.get(id)));
			if (!differs) continue;
			((store.refused ??= {})[definition.id] ??= []).push(other);
			reportServedDisagreement(root, definition, served.get(differs), values.get(differs));
		}
	}
}

function servedStateOf(root: object): ProtocolStatePayload | undefined {
	const text = (root as DormantRoot).querySelector?.(`script[type="${STATE_SCRIPT}"]`)?.textContent;
	if (!text) return undefined;
	try {
		return decodeProtocolPayloadLists(STATE_SCRIPT, JSON.parse(text) as ProtocolStatePayload);
	} catch {
		return undefined;
	}
}

function reportServedDisagreement(root: object, definition: Definition, own: unknown, other: unknown): void {
	const seen = reported.get(root) ?? new Set<string>();
	reported.set(root, seen);
	const key = `served:${definition.id}`;
	if (seen.has(key)) return;
	seen.add(key);
	const json = (value: unknown) => {
		try {
			return JSON.stringify(value);
		} catch {
			return String(value);
		}
	};
	console.error(
		Object.assign(
			new Error(
				`MARKLESS_SHARED_SERVED_VALUES_DIFFER: shared() definition "${definition.id}" was served with different values to two Markless roots on this page, so they do not share it: each keeps its own. This root was served ${json(own)}, another root ${json(other)}. Serve every root on the page the same values.`,
			),
			{ code: 'MARKLESS_SHARED_SERVED_VALUES_DIFFER', definitionId: definition.id },
		),
	);
}

function connectGraph(
	root: Host,
	graph: RuntimeGraph,
	bound: ReadonlyArray<Bound>,
	agreed: ReadonlyMap<string, unknown>,
): void {
	const life = root.__mL;
	const alive = () => root.__mL === life && root.isConnected !== false;
	// The value another container delivered, so its write here is not published back.
	const received = new Map<string, unknown>();
	// What this container last agreed with the instance; a cell that moved since has a write of its own still to publish.
	const synced = new Map<string, unknown>();
	for (const { instance, definition, cellIds } of bound) {
		const store = instancesAt(placesOf(root), definition);
		if (store?.dormant?.includes(root)) store.dormant = store.dormant.filter((other) => other !== root);
		const listener = {
			root,
			apply: (graphNodeId: string, value: unknown) => {
				if (!alive()) return false;
				if (!cellIds.includes(graphNodeId)) return true;
				if (synced.has(graphNodeId) && !sameValue(graph.read(graphNodeId, []), synced.get(graphNodeId)))
					return true;
				received.set(graphNodeId, value);
				synced.set(graphNodeId, cloneValue(value));
				graph.write({ graphNodeId, value });
				return true;
			},
		};
		for (const id of cellIds) synced.set(id, cloneValue(agreed.get(id)));
		const others = instance.listeners.filter((other) => other.root !== root);
		instance.listeners.splice(0, instance.listeners.length, ...others, listener);
		for (const graphNodeId of cellIds)
			graph.subscribe({
				id: `shared-instance:${graphNodeId}`,
				graphNodeId,
				path: [],
				run: (value) => {
					const delivered = received.has(graphNodeId) && received.get(graphNodeId) === value;
					received.delete(graphNodeId);
					synced.set(graphNodeId, cloneValue(value));
					if (delivered || !alive() || sameValue(instance.cells[graphNodeId], value)) return;
					instance.cells[graphNodeId] = cloneValue(value);
					publish(root, instance, definition, graphNodeId);
				},
			});
	}
}

function publish(
	root: Host,
	instance: ProtocolSharedInstance,
	definition: Definition,
	graphNodeId: string,
): void {
	for (const listener of instance.listeners.slice()) {
		if (listener.root === root) continue;
		if (listener.apply(graphNodeId, cloneValue(instance.cells[graphNodeId])) === false)
			instance.listeners.splice(instance.listeners.indexOf(listener), 1);
	}
	if (definition.scope === 'container') return;
	const store = instancesAt(placesOf(root), definition);
	const id = JSON.stringify(definition.id);
	for (const other of (store?.dormant ?? []).slice() as DormantRoot[]) {
		const url = other.querySelector(`script[${RESUME_MODULE_ATTRIBUTE}]`)?.getAttribute(RESUME_MODULE_ATTRIBUTE);
		if (!other.isConnected) store!.dormant = store!.dormant!.filter((root) => root !== other);
		else if (store!.refused?.[definition.id]?.includes(other)) continue;
		else if (url && other.querySelector(`script[type="${STATE_SCRIPT}"]`)?.textContent?.includes(id)) {
			store!.dormant = store!.dormant!.filter((root) => root !== other);
			other.__marklessDelegatedDispatch = true;
			void (other.__mResume ||= import(/* @vite-ignore */ moduleHref(url)) as Promise<ResumeModule>).then(
				(module) => wakeSharedContainer(other, module),
				(error) => globalThis.reportError?.(error),
			);
		}
	}
}

function liveDefinitions(state: ProtocolStatePayload): Definition[] {
	return (state.sharedDefinitions ?? []).filter((definition) => definition.scope !== 'subtree');
}

function instancesAt(
	places: Places,
	definition: Definition,
	create = false,
): ProtocolSharedInstances | undefined {
	const place = (definition.scope === 'container' ? places.container : places.document) as
		| Record<string, ProtocolSharedInstances | undefined>
		| null
		| undefined;
	if (!place) return undefined;
	const store = place[PROTOCOL_SHARED_INSTANCES_PROPERTY];
	if (store?.version === PROTOCOL_SHARED_INSTANCES_VERSION) return store;
	if (store || !create) return undefined;
	return (place[PROTOCOL_SHARED_INSTANCES_PROPERTY] = {
		version: PROTOCOL_SHARED_INSTANCES_VERSION,
		instances: Object.create(null) as Record<string, ProtocolSharedInstance>,
	});
}

function liveCells(ids: ReadonlyArray<string>, served: ReadonlyMap<string, unknown>) {
	const cells: Record<string, unknown> = Object.create(null);
	for (const id of ids) cells[id] = cloneValue(served.get(id));
	return cells;
}

function reportShapeMismatch(root: object, definition: Definition, live: string, own: string): void {
	const seen = reported.get(root) ?? new Set<string>();
	reported.set(root, seen);
	if (seen.has(definition.id)) return;
	seen.add(definition.id);
	console.error(
		Object.assign(
			new Error(
				`MARKLESS_SHARED_SHAPE_MISMATCH: shared() definition "${definition.id}" is already live in this document with a different shape, so this container keeps its own instance. Live: ${live}. This container: ${own}.`,
			),
			{ code: 'MARKLESS_SHARED_SHAPE_MISMATCH', definitionId: definition.id },
		),
	);
}

// Field names and value types, recursively; array items are not compared.
function shapeOf(value: unknown, seen = new Set<object>()): string {
	if (value === null) return 'null';
	if (Array.isArray(value)) return 'array';
	if (typeof value !== 'object') return typeof value;
	const prototype = Object.getPrototypeOf(value);
	if (prototype !== Object.prototype && prototype !== null)
		return Object.prototype.toString.call(value);
	if (seen.has(value)) return 'cycle';
	seen.add(value);
	const record = value as Record<string, unknown>;
	const shape = `{${Object.keys(record)
		.sort()
		.map((key) => `${JSON.stringify(key)}:${shapeOf(record[key], seen)}`)
		.join(',')}}`;
	seen.delete(value);
	return shape;
}

// Plain data, dates, maps and sets compare by structure; any other object only by identity.
export function sameValue(left: unknown, right: unknown, seen = new Map<object, object>()): boolean {
	if (Object.is(left, right)) return true;
	if (left instanceof Date || right instanceof Date)
		return left instanceof Date && right instanceof Date && left.getTime() === right.getTime();
	if (left instanceof Map || right instanceof Map)
		return (
			left instanceof Map &&
			right instanceof Map &&
			left.size === right.size &&
			[...left].every(([key, value]) => right.has(key) && sameValue(value, right.get(key), seen))
		);
	if (left instanceof Set || right instanceof Set)
		return (
			left instanceof Set &&
			right instanceof Set &&
			left.size === right.size &&
			[...left].every((value) => right.has(value))
		);
	if (!isPlain(left) || !isPlain(right) || Array.isArray(left) !== Array.isArray(right))
		return false;
	if (Array.isArray(left) && left.length !== (right as unknown[]).length) return false;
	if (seen.get(left) === right) return true;
	seen.set(left, right);
	const leftKeys = Object.keys(left);
	const rightRecord = right as Record<string, unknown>;
	return (
		leftKeys.length === Object.keys(right).length &&
		leftKeys.every(
			(key) =>
				Object.hasOwn(rightRecord, key) &&
				sameValue((left as Record<string, unknown>)[key], rightRecord[key], seen),
		)
	);
}

function isPlain(value: unknown): value is object {
	if (typeof value !== 'object' || !value) return false;
	const prototype = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === Array.prototype || prototype === null;
}

export function cloneValue<T>(value: T): T {
	try {
		return structuredClone(value);
	} catch {
		return value;
	}
}

// A CSR root may still sit in a template's inert document; the instance belongs to the page's.
function placesOf(root: object): Places {
	return {
		document: (globalThis as { readonly document?: object }).document ?? (root as Host).ownerDocument,
		container: root,
	};
}

// Absolute, so a dev server's import rewriting leaves it alone and the container's own resumer module is reused.
export function moduleHref(url: string): string {
	return new URL(url, (globalThis as { readonly location?: { readonly href: string } }).location?.href).href;
}
