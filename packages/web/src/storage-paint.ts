import {
	escapeScriptJson,
	STORAGE_SLOT_SYMBOL_KEY,
	storageSlotEntryKeyFromGraphNodeId,
	type ProtocolStatePayload,
	type ProtocolViewPayload,
	type StorageSeedMetadata,
} from '@markless/serializer';
import { PROTOCOL_LOCATOR_PATHS_ATTRIBUTE } from '@markless/serializer/protocol';
import type { RuntimePayloadType } from '../../serializer/src/protocol-client.ts';
import {
	protocolBranchAnchorComments,
	type ProtocolStorageLookup,
} from '../../serializer/src/payload-script-texts.ts';
import { createDomUpdateEntry } from './dom-update.ts';
import { marklessAttributeValue } from './dom-attribute.ts';
import { CONTAINER_ATTRIBUTE } from './fns/container-region.ts';
import {
	INLINE_RESUMER_ATTRIBUTE,
	STORAGE_PAINTED_PROPERTY,
	marklessStoragePaint,
	type StoragePaintCase,
	type StoragePaintPlan,
	type StoragePaintSpot,
	type StoragePaintValue,
} from './inline/storage-paint.ts';
import { servedElementAt, servedElementTree, withElementAttributes } from './locator-paths.ts';

// What each spot of a prerendered page shows for every saved storage() value, from its records and the compiler's lookups.

const PROTOCOL_STATE_SCRIPT_TYPE: RuntimePayloadType = 'markless/state';

/** The attribute naming the spots an element holds, and the one on <html> while spots are pending. */
export const STORAGE_PAINT_SPOT_ATTRIBUTE = 'm:s';
export const STORAGE_PAINT_PENDING_ATTRIBUTE = 'm-paint';
// A storage() value is one of a page's own strings or any other; past this many the page keeps the wake.
const MAX_STRUCTURE_CASES = 8;

/** How a graph node's value follows a saved value: not at all, as it is, through a table, or in a way the build cannot prepare. */
type Dependence =
	| { readonly kind: 'none' }
	| {
			readonly kind: 'value';
			readonly key: number;
			readonly format?: {
				readonly before: string;
				readonly after: string;
				readonly empty: string;
			};
	  }
	| {
			readonly kind: 'lookup';
			readonly key: number;
			readonly cases: ReadonlyArray<readonly [string, unknown]>;
			readonly otherwise: unknown;
	  }
	| {
			readonly kind: 'refused';
			readonly key: number;
			readonly reason: string;
			readonly source?: string;
			readonly at?: string;
	  };

export type StoragePaintVariant = {
	readonly view: ProtocolViewPayload;
	readonly anchors: ReadonlyArray<{
		readonly kind: string;
		readonly id: string;
		readonly html: string;
		readonly elementStart: number;
		readonly elementEnd: number;
	}>;
	/** The payload scripts' text this render serves, by script type. */
	readonly scripts: ReadonlyArray<readonly [type: string, text: string]>;
	readonly paths: string | null;
	/** Everything the page's inline scripts are built from; a variant must match the page's own. */
	readonly wiring: string;
};

export type StoragePaintInput = {
	readonly state: ProtocolStatePayload;
	/** The compiler's lookups by computed graph node, which the served records leave out. */
	readonly lookups: ReadonlyMap<string, ProtocolStorageLookup>;
	readonly view: ProtocolViewPayload;
	/** The page html as served, its element marks already written. */
	readonly html: string;
	readonly seeds: ReadonlyArray<StorageSeedMetadata>;
	readonly wiring: string;
	/** The payload scripts' text the page itself serves, by script type. */
	readonly scripts: ReadonlyArray<readonly [type: string, text: string]>;
	/** The page rendered again with one storage() key holding `value`. */
	readonly render: (key: string, value: string) => Promise<StoragePaintVariant | null>;
	readonly nonce?: string;
	readonly page?: string;
	/** The head script's function, minified by the build; its authored text otherwise. */
	readonly source?: string;
};

export type StoragePaintResult = {
	/** The head script and style, or empty when no spot shows a saved value. */
	readonly head: string;
	readonly html: string;
	/** Every spot shows its saved value before the first frame, so nothing needs the wake that corrects them. */
	readonly covered: boolean;
	readonly warnings: ReadonlyArray<string>;
};

export async function planStoragePaint(input: StoragePaintInput): Promise<StoragePaintResult> {
	const unchanged = (warnings: ReadonlyArray<string> = []) => ({
		head: '',
		html: input.html,
		covered: false,
		warnings,
	});
	const records = input.state.storage ?? [];
	const keys: Array<readonly [string, string, string]> = [];
	const keyIndex = new Map<string, number>();
	for (const record of records) {
		const slotKey = storageSlotEntryKeyFromGraphNodeId(record.graphNodeId);
		const seed = input.seeds.find((candidate) => candidate.slotKey === slotKey);
		if (!seed) return unchanged();
		keyIndex.set(
			record.graphNodeId,
			keys.push([slotKey, seed.fallback, record.graphNodeId]) - 1,
		);
	}
	if (keys.length === 0) return unchanged();
	const warnings: string[] = [];
	const refuse = (key: number, spot: string | undefined, why: string, at?: string) => {
		warnings.push(storagePaintWarning(input.page, keys[key]![0], spot, why, at));
		return unchanged(warnings);
	};

	const computed = new Map(input.state.computed.map((record) => [record.graphNodeId, record]));
	const dependence = new Map<string, Dependence>();
	const depend = (graphNodeId: string, visiting = new Set<string>()): Dependence => {
		const known = dependence.get(graphNodeId);
		if (known) return known;
		const key = keyIndex.get(graphNodeId);
		if (key !== undefined) return { kind: 'value', key };
		const record = computed.get(graphNodeId);
		if (!record || visiting.has(graphNodeId)) return { kind: 'none' };
		visiting.add(graphNodeId);
		const reads = (record.dependencies ?? []).map((read) => ({
			read,
			on: depend(read.graphNodeId, visiting),
		}));
		const reached = reads.filter(
			(
				entry,
			): entry is {
				read: (typeof reads)[number]['read'];
				on: Exclude<Dependence, { kind: 'none' }>;
			} => entry.on.kind !== 'none',
		);
		let found: Dependence = { kind: 'none' };
		if (reached.length > 0) {
			const lookup = input.lookups.get(graphNodeId);
			const [only] = reached;
			// A read beside the one saved value is an enclosing arm's test: the compiler's lookup already refused any other.
			const single = reached.length === 1 && only!.read.path.length === 0;
			const root =
				single && (only!.on.kind === 'value' || only!.on.kind === 'lookup')
					? only!.on
					: undefined;
			if (lookup?.kind === 'refused')
				found = {
					kind: 'refused',
					key: only!.on.key,
					reason: lookup.reason,
					source: lookup.source,
					at: lookup.at,
				};
			else if (!lookup || !root || (root.kind === 'value' && root.format))
				found = { kind: 'refused', key: only!.on.key, reason: 'other-reads' };
			else if (lookup.kind === 'value')
				found =
					root.kind === 'value'
						? {
								kind: 'value',
								key: root.key,
								...(lookup.format && { format: lookup.format }),
							}
						: root;
			else
				found = {
					kind: 'lookup',
					key: root.key,
					cases: lookup.cases,
					otherwise: lookup.otherwise,
				};
		}
		dependence.set(graphNodeId, found);
		return found;
	};

	const view = input.view;
	const reachesStorage = (record: unknown) =>
		graphNodeIdsIn(record).find((graphNodeId) => depend(graphNodeId).kind !== 'none');
	// Every place the page's records read a saved value, by where it sits; spots and tests are handled below.
	for (const [field, reason] of [
		['keyedRepeats', 'list'],
		['asyncBoundaries', 'async'],
		['events', 'target'],
		['elementHandles', 'target'],
		['asyncRunners', 'async'],
	] as const) {
		const read = reachesStorage((view as Record<string, unknown>)[field]);
		if (read) return refuse(keyOf(depend(read)), undefined, reason);
	}
	for (const field of Object.keys(view))
		if (!KNOWN_VIEW_FIELDS.has(field)) {
			const read = reachesStorage((view as Record<string, unknown>)[field]);
			if (read) return refuse(keyOf(depend(read)), undefined, 'target');
		}

	// An effect reading a saved value runs when the page wakes, so such a page keeps its wake.
	const effectReads = view.behaviors.some((behavior) => reachesStorage(behavior));
	const tree = servedElementTree(input.html);
	const locatorIndex = new Map(
		view.locators.map((locator) => [locator.hostNodeId, locator.index]),
	);
	const spots: StoragePaintSpot[] = [];
	const marks = new Map<number, number[]>();
	for (const update of view.domUpdates) {
		const on = depend(update.graphNodeId);
		if (on.kind === 'none') continue;
		const source = (update as { readonly source?: string }).source;
		if (on.kind === 'refused') return refuse(on.key, on.source ?? source, on.reason, on.at);
		const index = locatorIndex.get(update.hostNodeId);
		const spot = index === undefined || !update.target ? null : spotFor(on, update.target);
		if (!spot) return refuse(on.key, source, 'target');
		marks.set(index!, [...(marks.get(index!) ?? []), spots.push(spot) - 1]);
	}

	type Structural = {
		readonly id: string;
		readonly values: ReadonlyArray<string>;
		readonly key: number;
	};
	const structural: Structural[] = [];
	for (const branch of view.branches ?? []) {
		const reads = [
			...(branch.testReads ?? []),
			...((branch.contentReads ?? []) as ReadonlyArray<{ readonly graphNodeId: string }>),
		];
		const ons = reads
			.map((read) => depend(read.graphNodeId))
			.filter((on) => on.kind !== 'none');
		// Text an arm shows with no element of its own is refreshed through the arm's range, which nothing here writes.
		const contentRead = ((branch.contentReads ?? []) as ReadonlyArray<{ readonly graphNodeId: string }>).find(
			(read) => depend(read.graphNodeId).kind !== 'none',
		);
		if (contentRead) return refuse(keyOf(depend(contentRead.graphNodeId)), undefined, 'arm');
		const taken = (branch as { readonly takenArm?: number }).takenArm;
		const shownArm = taken === undefined ? undefined : branch.armRecords?.[taken];
		const steps = tree.blockSteps.get(branch.startAnchor.index);
		for (const update of shownArm?.domUpdates ?? []) {
			const on = depend(update.graphNodeId as string);
			if (on.kind === 'none') continue;
			const source = update.source as string | undefined;
			if (on.kind === 'refused') return refuse(on.key, on.source ?? source, on.reason, on.at);
			const index =
				steps && servedElementAt(tree, steps, update.hostPath as ReadonlyArray<number>);
			const spot =
				index === undefined || !update.target ? null : spotFor(on, update.target as never);
			if (!spot) return refuse(on.key, source, 'target');
			marks.set(index!, [...(marks.get(index!) ?? []), spots.push(spot) - 1]);
		}
		const served = branch.servedArmRecords;
		const offset = tree.commentElementIndexes[branch.startAnchor.index];
		const armIndex = new Map(
			(served?.locators ?? []).map((locator) => [locator.hostNodeId, locator.index]),
		);
		for (const update of served?.domUpdates ?? []) {
			const on = depend(update.graphNodeId);
			if (on.kind === 'none') continue;
			const source = (update as { readonly source?: string }).source;
			if (on.kind === 'refused') return refuse(on.key, on.source ?? source, on.reason, on.at);
			const at = armIndex.get(update.hostNodeId);
			const index = offset === undefined || at === undefined ? undefined : offset + at;
			const spot = index === undefined || !update.target ? null : spotFor(on, update.target);
			if (!spot) return refuse(on.key, source, 'target');
			marks.set(index!, [...(marks.get(index!) ?? []), spots.push(spot) - 1]);
		}
		const shownRead = reachesStorage([
			shownArm?.events,
			served?.events,
			served?.keyedRepeats,
			served?.branches,
		]);
		if (shownRead) return refuse(keyOf(depend(shownRead)), undefined, 'arm');
		if (ons.length === 0) continue;
		const on = ons[0]!;
		if (on.kind === 'refused') return refuse(on.key, on.source, on.reason, on.at);
		if (ons.some((other) => other.kind === 'refused' || keyOf(other) !== on.key))
			return refuse(on.key, undefined, 'arm');
		const values =
			on.kind === 'lookup'
				? on.cases.map(([value]) => value)
				: (branch.armTests ?? []).some((test) => typeof test === 'string')
					? (branch.armTests as ReadonlyArray<unknown>).filter(
							(test): test is string => typeof test === 'string',
						)
					: [''];
		structural.push({ id: branch.id, values, key: on.key });
	}

	// A value the page serves for a computed over a saved value is the starting value's; each saved value needs its own.
	let servesDerived = false;
	for (const record of input.state.computed) {
		if (record.value === undefined) continue;
		const on = depend(record.graphNodeId);
		if (on.kind === 'none') continue;
		if (on.kind !== 'lookup')
			return refuse(
				on.key,
				on.kind === 'refused' ? on.source : undefined,
				on.kind === 'refused' ? on.reason : 'target',
				on.kind === 'refused' ? on.at : undefined,
			);
		structural.push({
			id: record.graphNodeId,
			values: on.cases.map(([value]) => value),
			key: on.key,
		});
		servesDerived = true;
	}

	let structure: StoragePaintPlan[2] = 0;
	if (structural.length > 0) {
		const key = structural[0]!.key;
		if (structural.some((branch) => branch.key !== key))
			return refuse(structural[1]!.key, undefined, 'several');
		const values = [...new Set(structural.flatMap((branch) => branch.values))];
		if (values.length + 1 > MAX_STRUCTURE_CASES) return refuse(key, undefined, 'several');
		const fallback = keys[key]![1];
		const other = values.includes(fallback) ? otherValue(values) : undefined;
		const cases: StoragePaintCase[] = [];
		for (const value of [...values, other]) {
			if (value === fallback || (value === undefined && other === undefined)) {
				cases.push(0);
				continue;
			}
			const variant = await input.render(keys[key]![0], value ?? other!);
			if (!variant || variant.wiring !== input.wiring) return refuse(key, undefined, 'arm');
			const shown = changedArms(view, variant.view);
			if (shown === null) return refuse(key, undefined, 'arm');
			if (shown.length === 0 && !servesDerived) {
				cases.push(0);
				continue;
			}
			const arms: Array<readonly [string, string, string]> = [];
			for (const id of shown) {
				const anchor = variant.anchors.find(
					(candidate) => candidate.kind === 'branch' && candidate.id === id,
				);
				if (!anchor) return refuse(key, undefined, 'arm');
				// The arm was rendered with every other saved value at its start, and with a stand-in for "anything else".
				const html = armWithSpots(variant.view, id, anchor, depend, spots, value === undefined ? undefined : key);
				if (html === null) return refuse(key, undefined, 'arm');
				const [start, end] = protocolBranchAnchorComments(id);
				arms.push([start, end, html]);
			}
			const served = new Map(input.scripts);
			cases.push([
				arms,
				variant.scripts.filter(([type, text]) => served.get(type) !== text),
				arms.length > 0 ? variant.paths : null,
			]);
		}
		if (cases.some(Boolean)) structure = [key, values, cases];
	}
	if (spots.length === 0 && !structure)
		return { head: '', html: input.html, covered: !effectReads, warnings };

	const plan: StoragePaintPlan = [
		keys,
		spots,
		structure,
		[
			STORAGE_PAINT_SPOT_ATTRIBUTE,
			STORAGE_PAINT_PENDING_ATTRIBUTE,
			CONTAINER_ATTRIBUTE,
			PROTOCOL_LOCATOR_PATHS_ATTRIBUTE,
			PROTOCOL_STATE_SCRIPT_TYPE,
			INLINE_RESUMER_ATTRIBUTE,
			STORAGE_PAINTED_PROPERTY,
		],
	];
	const nonce = input.nonce
		? ` nonce="${input.nonce.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`
		: '';
	const source = `(${input.source ?? marklessStoragePaint.toString()})(${JSON.stringify(STORAGE_SLOT_SYMBOL_KEY)},${escapeScriptJson(JSON.stringify(plan))})`;
	const pending = spots.some((spot) => spot[1] === 0) || !!structure;
	const style = pending
		? `<style${nonce}>:root[${STORAGE_PAINT_PENDING_ATTRIBUTE}] [${STORAGE_PAINT_SPOT_ATTRIBUTE.replace(':', '\\:')}]{visibility:hidden}</style>`
		: '';
	return {
		head: `<script${nonce}>${source.replace(/<\/(script)/gi, '<\\/$1')}</script>${style}`,
		html: withElementAttributes(
			input.html,
			tree.nameEnds,
			STORAGE_PAINT_SPOT_ATTRIBUTE,
			new Map([...marks].map(([index, ids]) => [index, ids.join(' ')])),
		),
		covered: !effectReads,
		warnings,
	};
}

function keyOf(on: Dependence): number {
	return on.kind === 'none' ? 0 : on.key;
}

// What one update writes for a saved value, worked out with the same formatting the runtime writes with.
function spotFor(
	on: Extract<Dependence, { readonly kind: 'value' | 'lookup' }>,
	target: NonNullable<ProtocolViewPayload['domUpdates'][number]['target']>,
): StoragePaintSpot | null {
	const probe = createDomUpdateEntry({ locator: '', target, value: '' });
	if (
		probe.type === 'setText' &&
		((target as { readonly sibling?: unknown }).sibling ?? (target as { readonly mark?: unknown }).mark) !== undefined
	)
		return null;
	if (probe.type === 'setAttr' && probe.name.includes(':')) return null;
	const op =
		probe.type === 'setText'
			? 0
			: probe.type === 'setAttr'
				? 1
				: probe.type === 'setProp'
					? 2
					: null;
	if (op === null) return null;
	const argument =
		probe.type === 'setText'
			? ((target as { readonly textNode?: number }).textNode ?? null)
			: (probe as { readonly name: string }).name;
	const written = (value: unknown): unknown => {
		const entry = createDomUpdateEntry({ locator: '', target, value });
		if (entry.type === 'setText') return entry.value == null ? '' : String(entry.value);
		if (entry.type === 'setAttr') return marklessAttributeValue(entry.name, entry.value);
		return (entry as { readonly value: unknown }).value;
	};
	if (on.kind === 'lookup') {
		const table: Record<string, unknown> = {};
		const otherwise = written(on.otherwise);
		for (const [value, result] of on.cases) {
			const out = written(result);
			if (out !== otherwise)
				Object.defineProperty(table, value, { value: out, enumerable: true });
		}
		return [on.key, op, argument, { t: table, o: otherwise }];
	}
	const shaped = (value: string) =>
		on.format
			? value === ''
				? on.format.empty
				: on.format.before + value + on.format.after
			: value;
	const [a, b] = ['\u0001', '\u0002'];
	const first = written(shaped(a));
	const second = written(shaped(b));
	const empty = written(shaped(''));
	if (typeof first === 'string' && typeof second === 'string') {
		const at = first.indexOf(a);
		const before = first.slice(0, at);
		const after = first.slice(at + 1);
		if (at >= 0 && second === before + b + after && typeof empty === 'string') {
			const value: StoragePaintValue =
				before === '' && after === '' && empty === '' ? 0 : { f: [before, after, empty] };
			return [on.key, op, argument, value];
		}
	}
	return first === second ? [on.key, op, argument, { t: { '': empty }, o: first }] : null;
}

// The branches whose arm another value shows, outermost only; null when the two renders do not line up.
function changedArms(base: ProtocolViewPayload, variant: ProtocolViewPayload): string[] | null {
	const byId = new Map((variant.branches ?? []).map((branch) => [branch.id, branch]));
	const changed: Array<{ readonly id: string; readonly start: number; readonly end: number }> =
		[];
	for (const branch of base.branches ?? []) {
		const other = byId.get(branch.id);
		const taken = (branch as { readonly takenArm?: number }).takenArm;
		if (!other) {
			if (
				changed.some(
					(outer) =>
						branch.startAnchor.index > outer.start &&
						branch.endAnchor.index < outer.end,
				)
			)
				continue;
			return null;
		}
		if ((other as { readonly takenArm?: number }).takenArm === taken) continue;
		if (
			changed.some(
				(outer) =>
					branch.startAnchor.index > outer.start && branch.endAnchor.index < outer.end,
			)
		)
			continue;
		changed.push({
			id: branch.id,
			start: branch.startAnchor.index,
			end: branch.endAnchor.index,
		});
	}
	return changed.map((branch) => branch.id);
}

// The arm's html with its spots marked, the way the page's own spots are; null when one cannot be.
function armWithSpots(
	view: ProtocolViewPayload,
	branchId: string,
	anchor: { readonly html: string; readonly elementStart: number; readonly elementEnd: number },
	depend: (graphNodeId: string) => Dependence,
	spots: StoragePaintSpot[],
	// The key the arm was rendered with its saved value for, whose spots it already shows right.
	exact?: number,
): string | null {
	const tree = servedElementTree(anchor.html);
	const marks = new Map<number, number[]>();
	const branch = view.branches?.find((candidate) => candidate.id === branchId);
	const add = (index: number | undefined, update: { readonly graphNodeId?: unknown; readonly target?: unknown }) => {
		const on = depend(update.graphNodeId as string);
		if (on.kind === 'none' || on.key === exact) return true;
		const spot = index === undefined || on.kind === 'refused' ? null : spotFor(on, update.target as never);
		if (!spot) return false;
		marks.set(index!, [...(marks.get(index!) ?? []), spots.push(spot) - 1]);
		return true;
	};
	const inArm = new Map(
		view.locators
			.filter((locator) => locator.index > anchor.elementStart && locator.index <= anchor.elementEnd)
			.map((locator) => [locator.hostNodeId, locator.index - anchor.elementStart]),
	);
	for (const update of view.domUpdates)
		if (inArm.has(update.hostNodeId) && !add(inArm.get(update.hostNodeId), update)) return null;
	const served = branch?.servedArmRecords;
	const servedIndex = new Map((served?.locators ?? []).map((locator) => [locator.hostNodeId, locator.index + 1]));
	for (const update of served?.domUpdates ?? []) if (!add(servedIndex.get(update.hostNodeId), update)) return null;
	const taken = (branch as { readonly takenArm?: number } | undefined)?.takenArm;
	for (const update of (taken === undefined ? undefined : branch?.armRecords?.[taken])?.domUpdates ?? [])
		if (!add(servedElementAt(tree, tree.addressSteps[0], update.hostPath as ReadonlyArray<number>), update))
			return null;
	// A branch inside the arm addresses its hosts from its own anchor, which the arm's html counts from its start.
	for (const nested of view.branches ?? []) {
		if (!branch || nested.startAnchor.index <= branch.startAnchor.index || nested.endAnchor.index >= branch.endAnchor.index)
			continue;
		const steps = tree.blockSteps.get(nested.startAnchor.index - branch.startAnchor.index - 1);
		const shown = (nested as { readonly takenArm?: number }).takenArm;
		for (const update of (shown === undefined ? undefined : nested.armRecords?.[shown])?.domUpdates ?? [])
			if (!add(steps && servedElementAt(tree, steps, update.hostPath as ReadonlyArray<number>), update)) return null;
	}
	return withElementAttributes(
		anchor.html,
		tree.nameEnds,
		STORAGE_PAINT_SPOT_ATTRIBUTE,
		new Map([...marks].map(([index, ids]) => [index, ids.join(' ')])),
	);
}

function otherValue(values: ReadonlyArray<string>): string {
	let other = '\u0000';
	while (values.includes(other)) other += '\u0000';
	return other;
}

const KNOWN_VIEW_FIELDS = new Set([
	'version',
	'locators',
	'domUpdates',
	'branches',
	'behaviors',
	'keyedRepeats',
	'asyncBoundaries',
	'events',
	'elementHandles',
	'asyncRunners',
]);

// Every graph node a record names, under `graphNodeId` or a field ending in it.
function graphNodeIdsIn(record: unknown, found: string[] = []): string[] {
	if (Array.isArray(record)) for (const item of record) graphNodeIdsIn(item, found);
	else if (record && typeof record === 'object')
		for (const [field, value] of Object.entries(record)) {
			if (
				typeof value === 'string' &&
				(field === 'graphNodeId' || field.endsWith('GraphNodeId'))
			)
				found.push(value);
			else graphNodeIdsIn(value, found);
		}
	return found;
}

const REASONS: Record<string, readonly [why: string, instead: string]> = {
	reshapes: [
		'works the saved value into something new (a string method, a template string, arithmetic)',
		"compare the value with fixed strings instead, for example `mode === 'night' ? 'NIGHT' : 'DAY'`",
	],
	call: [
		'passes the saved value to a function',
		"compare the value with fixed strings instead, for example `mode === 'night' ? 'Night' : 'Day'`, or look it up in a fixed object such as `({ night: 'Night', day: 'Day' })[mode]`",
	],
	'other-reads': [
		'combines the saved value with another changing value',
		'work out each part from the saved value alone',
	],
	list: [
		'builds a list (`@for`) from the saved value',
		'show the rows with `@if` arms compared with fixed strings, or keep the list and accept the brief correction',
	],
	async: ['reads the saved value inside a `@try` block', 'read it outside the `@try` block'],
	arm: [
		'shows an `@if` or `@switch` arm the build cannot prepare for every saved value',
		"compare the value with fixed strings in the test, for example `@if (mode === 'night')`",
	],
	several: [
		'decides `@if` arms from more than one saved value, or from too many different strings',
		'decide each `@if` from one saved value compared with a few fixed strings',
	],
	target: [
		'writes the saved value somewhere the build cannot fill in ahead of time',
		'write it into an attribute or the text of an element',
	],
};

function storagePaintWarning(
	page: string | undefined,
	key: string,
	spot: string | undefined,
	reason: string,
	at: string | undefined,
): string {
	const [why, instead] = REASONS[reason] ?? REASONS.reshapes!;
	const where = spot ? `\`${spot}\`${at ? ` (${at})` : ''}` : 'a spot';
	const warning = {
		code: 'MARKLESS_STORAGE_FIRST_PAINT_UNPREPARED',
		severity: 'warning',
		message: `on the prerendered page ${page ?? ''}, ${where} ${why} from storage('${key}'), so a visitor with a saved value sees the starting value until the page wakes. To show the saved value in the first frame, ${instead}.`,
	};
	return `${warning.code}: ${warning.message}`;
}
