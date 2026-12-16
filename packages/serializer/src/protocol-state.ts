import { protocolStateVersion } from './protocol-constants.ts';
import type { ProtocolStatePayload } from './protocol.ts';
import { valueAlongPaths } from './value-paths.ts';
import {
	serializeGraphValue,
	type SerializedGraphPayload,
	type SerializationDiagnostic,
} from './value.ts';

export type ProtocolAsyncComputedSnapshotInput =
	| {
			readonly status: 'idle';
			readonly version: 0;
	  }
	| {
			readonly status: 'pending';
			readonly version: number;
			readonly key: unknown;
	  }
	| {
			readonly status: 'fulfilled';
			readonly version: number;
			readonly key: unknown;
			readonly value: unknown;
	  }
	| {
			readonly status: 'rejected';
			readonly version: number;
			readonly key: unknown;
			readonly error: unknown;
	  };

export type ProtocolStatePayloadInput = {
	readonly cells: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly name: string;
		readonly valueKind: 'scalar' | 'object' | 'array' | 'unknown';
		readonly value: unknown;
	}>;
	readonly computed?: ReadonlyArray<
		Omit<ProtocolStatePayload['computed'][number], 'snapshot'> & {
			readonly snapshot?: ProtocolAsyncComputedSnapshotInput;
		}
	>;
	readonly sharedSeeds?: ProtocolStatePayload['sharedSeeds'];
	readonly sharedDefinitions?: ProtocolStatePayload['sharedDefinitions'];
	readonly storage?: ProtocolStatePayload['storage'];
};

export type ProtocolStateSerializationDiagnostic = SerializationDiagnostic & {
	readonly graphNodeId: string;
	readonly cellName: string;
};

export class ProtocolStateSerializationError
	extends Error
	implements ProtocolStateSerializationDiagnostic
{
	readonly code: SerializationDiagnostic['code'];
	readonly severity: SerializationDiagnostic['severity'];
	readonly phase: SerializationDiagnostic['phase'];
	readonly title: SerializationDiagnostic['title'];
	readonly path: SerializationDiagnostic['path'];
	readonly statePath: SerializationDiagnostic['statePath'];
	readonly valueKind: SerializationDiagnostic['valueKind'];
	readonly why: SerializationDiagnostic['why'];
	readonly suggestions: SerializationDiagnostic['suggestions'];
	readonly docsUrl: SerializationDiagnostic['docsUrl'];
	readonly graphNodeId: string;
	readonly cellName: string;

	constructor(diagnostic: ProtocolStateSerializationDiagnostic) {
		super(diagnostic.message);
		this.name = 'ProtocolStateSerializationError';
		this.code = diagnostic.code;
		this.severity = diagnostic.severity;
		this.phase = diagnostic.phase;
		this.title = diagnostic.title;
		this.path = diagnostic.path;
		this.statePath = diagnostic.statePath;
		this.valueKind = diagnostic.valueKind;
		this.why = diagnostic.why;
		this.suggestions = diagnostic.suggestions;
		this.docsUrl = diagnostic.docsUrl;
		this.graphNodeId = diagnostic.graphNodeId;
		this.cellName = diagnostic.cellName;
	}
}

export function createProtocolStatePayload(input: ProtocolStatePayloadInput): ProtocolStatePayload {
	const storage = input.storage ?? [];
	return {
		version: protocolStateVersion(storage),
		cells: input.cells.map((cell) => {
			const result = serializeGraphValue(cell.value);
			if (!result.ok) {
				throw protocolStateSerializationError(cell, result.diagnostics[0]);
			}

			return {
				graphNodeId: cell.graphNodeId,
				name: cell.name,
				valueKind: cell.valueKind,
				value: result.payload,
			};
		}),
		computed: (input.computed ?? []).map(serializeComputedSnapshot),
		...(input.sharedSeeds?.length ? { sharedSeeds: input.sharedSeeds } : {}),
		sharedDefinitions: input.sharedDefinitions,
		...(storage.length > 0 ? { storage } : {}),
	};
}

/** Encodes one state value, throwing an error that names the state path and the value's type. */
export function serializeStateCellValue(cell: {
	readonly graphNodeId: string;
	readonly name?: string;
	readonly value: unknown;
}): SerializedGraphPayload {
	const result = serializeGraphValue(cell.value);
	if (result.ok) return result.payload;
	throw protocolStateSerializationError(
		{
			graphNodeId: cell.graphNodeId,
			name: cell.name ?? '',
			valueKind: 'unknown',
			value: cell.value,
		},
		result.diagnostics[0],
	);
}

// Live-value cells (directValue, need 14) hold values that never crossed
// HTML. Before a payload is SERVED, those values must become envelope-encoded
// `value` fields — payload decoding rejects a leaked directValue. Cells that
// are already encoded pass through untouched.
export function serializeRuntimeStateCells(
	cells: ProtocolStatePayload['cells'],
): ProtocolStatePayload['cells'] {
	return cells.map((cell) => {
		if (cell.directValue === undefined) return cell;
		const durable = {
			graphNodeId: cell.graphNodeId,
			name: cell.name ?? '',
			valueKind: cell.valueKind ?? ('unknown' as const),
			value: cell.directValue,
		};
		const result = serializeGraphValue(cell.directValue);
		if (!result.ok) {
			throw protocolStateSerializationError(durable, result.diagnostics[0]);
		}
		return { ...durable, value: result.payload };
	});
}

// Render paths attach raw snapshots at runtime (SSR awaits async work, then
// records the settled result); the served payload needs envelope-encoded
// key/value fields, so hosts re-encode through this before emitting scripts.
export function serializeRuntimeAsyncSnapshots(
	computed: ProtocolStatePayload['computed'],
): ProtocolStatePayload['computed'] {
	return computed.map((record) =>
		serializeComputedSnapshot(record as never),
	) as ProtocolStatePayload['computed'];
}

function serializeComputedSnapshot(
	computed: NonNullable<ProtocolStatePayloadInput['computed']>[number],
): ProtocolStatePayload['computed'][number] {
	if (!computed.snapshot) return computed;
	if (computed.snapshot.status === 'idle')
		return computed as ProtocolStatePayload['computed'][number];

	const key = serializeProtocolStateField(computed, 'key', computed.snapshot.key);
	if (computed.snapshot.status === 'pending') {
		return {
			...computed,
			snapshot: {
				status: computed.snapshot.status,
				version: computed.snapshot.version,
				key,
			},
		};
	}

	if (computed.snapshot.status === 'fulfilled') {
		return {
			...computed,
			snapshot: {
				status: computed.snapshot.status,
				version: computed.snapshot.version,
				key,
				value: serializeProtocolStateField(computed, 'value', computed.snapshot.value),
			},
		};
	}

	return {
		...computed,
		snapshot: {
			status: computed.snapshot.status,
			version: computed.snapshot.version,
			key,
			error: serializeProtocolStateField(
				computed,
				'error',
				durableError(computed.snapshot.error),
			),
		},
	};
}


/**
 * What code can read of one async value a component settles: `paths` into its value (an empty
 * path reads it whole) and whether a `@catch` can show its error. The build decides both.
 */
export type ServedValueRead = readonly [
	graphNodeId: string,
	paths: ReadonlyArray<ReadonlyArray<string>>,
	errorRead: 0 | 1,
];

/** A settled snapshot with only what code reads kept: the value along its paths, and an error's message only where it is shown. */
export function snapshotAlongReads<S extends { readonly status: string; readonly value?: unknown; readonly error?: unknown }>(
	snapshot: S,
	read: ServedValueRead,
): S {
	if (snapshot.status === 'fulfilled') return { ...snapshot, value: valueAlongPaths(snapshot.value, read[1]) };
	if (snapshot.status !== 'rejected' || read[2] === 1) return snapshot;
	return { ...snapshot, error: snapshot.error instanceof Error ? { $type: 'error', name: snapshot.error.name } : undefined };
}

/** The fields of a caught Error a server-rendered page sends to the browser; any other field is gone after the page loads. */
export const DURABLE_ERROR_FIELDS: ReadonlySet<string> = new Set(['name', 'message']);

// A live Error is not durable graph state; its name and message are, so a handled failure never fails the render.
export function durableError(error: unknown): unknown {
	if (error instanceof Error) {
		const fields: Record<string, unknown> = { $type: 'error' };
		for (const field of DURABLE_ERROR_FIELDS) fields[field] = error[field as keyof Error];
		return fields;
	}
	return error;
}

function serializeProtocolStateField(
	computed: NonNullable<ProtocolStatePayloadInput['computed']>[number],
	field: string,
	value: unknown,
): SerializedGraphPayload {
	const result = serializeGraphValue(value);
	if (!result.ok) {
		throw protocolStateSerializationError(
			{
				graphNodeId: computed.graphNodeId,
				name: `${computed.name}.snapshot.${field}`,
				valueKind: 'unknown',
				value,
			},
			result.diagnostics[0],
		);
	}

	return result.payload;
}

function protocolStateSerializationError(
	cell: ProtocolStatePayloadInput['cells'][number],
	diagnostic: SerializationDiagnostic | undefined,
): ProtocolStateSerializationError {
	const cellPrefix = cell.name === '' ? cell.graphNodeId : cell.name;
	const base = diagnostic ?? {
		code: 'MARKLESS_SERIALIZE_UNSUPPORTED_VALUE' as const,
		severity: 'error' as const,
		phase: 'serialization' as const,
		title: 'Cannot serialize graph state value' as const,
		path: [],
		statePath: cellPrefix,
		valueKind: 'unknown',
		message: `Cannot serialize value at ${cellPrefix} because unknown values are not durable graph state.`,
		why: 'Serialization is for durable graph state. Functions and host/runtime resources cannot be restored during resume.',
		suggestions: [
			{
				message:
					'Move runtime resources into attach={...}, make the value serializable state, or derive it with computed().',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SERIALIZE_UNSUPPORTED_VALUE',
	};
	const statePath = base.statePath === '<root>' ? cellPrefix : `${cellPrefix}.${base.statePath}`;

	return new ProtocolStateSerializationError({
		...base,
		graphNodeId: cell.graphNodeId,
		cellName: cell.name,
		statePath,
		message: `Cannot serialize value at ${statePath} because ${base.valueKind} values are not durable graph state.`,
	});
}
