import {
	bytesToBase64,
	GRAPH_VALUE_BINARY_PROTOCOL_VERSION,
	type GraphValueProtocolVersion,
} from './value-binary.ts';
import { GRAPH_VALUE_PROTOCOL_VERSION } from './value-constants.ts';

export type SerializedPrimitive =
	| null
	| string
	| number
	| boolean
	| { readonly $type: 'undefined' }
	| { readonly $type: 'bigint'; readonly value: string }
	| { readonly $type: 'number'; readonly value: NonFiniteNumberName };

/** JSON has no form for these, so a bare number slot would print as `null`. */
export type NonFiniteNumberName = 'Infinity' | '-Infinity' | 'NaN';

export type SerializedSlot =
	| SerializedPrimitive
	| { readonly $ref: number }
	| { readonly $type: 'date'; readonly value: string }
	| { readonly $type: 'regexp'; readonly source: string; readonly flags: string }
	| { readonly $type: 'url'; readonly value: string };

export type SerializedRecord =
	| {
			readonly id: number;
			readonly type: 'object';
			readonly fields: ReadonlyArray<readonly [string, SerializedSlot]>;
	  }
	| {
			readonly id: number;
			readonly type: 'array';
			readonly items: ReadonlyArray<SerializedSlot>;
	  }
	| {
			readonly id: number;
			readonly type: 'map';
			readonly entries: ReadonlyArray<readonly [SerializedSlot, SerializedSlot]>;
	  }
	| {
			readonly id: number;
			readonly type: 'set';
			readonly values: ReadonlyArray<SerializedSlot>;
	  }
	| {
			readonly id: number;
			readonly type: 'date';
			readonly value: string;
	  }
	| {
			readonly id: number;
			readonly type: 'regexp';
			readonly source: string;
			readonly flags: string;
	  }
	| {
			readonly id: number;
			readonly type: 'url';
			readonly value: string;
	  }
	| {
			readonly id: number;
			readonly type: 'array-buffer';
			/** Version 1 only: one number per byte. Readers still accept it. */
			readonly bytes: ReadonlyArray<number>;
	  }
	| {
			readonly id: number;
			readonly type: 'typed-array';
			readonly arrayType: TypedArrayName;
			readonly buffer: SerializedSlot;
			readonly byteOffset: number;
			readonly length: number;
	  }
	| {
			readonly id: number;
			readonly type: 'data-view';
			readonly buffer: SerializedSlot;
			readonly byteOffset: number;
			readonly byteLength: number;
	  }
	| {
			readonly id: number;
			readonly type: 'array-buffer';
			/** The bytes as base64 text. */
			readonly inline: string;
	  }
	| {
			readonly id: number;
			readonly type: 'array-buffer';
			/** Where the bytes travel as a file of their own, named by their content. */
			readonly file: string;
			readonly byteLength: number;
			/** The file's Subresource Integrity hash, `sha256-<base64>`. */
			readonly integrity: string;
	  };

export const TYPED_ARRAY_NAMES = [
	'Int8Array',
	'Uint8Array',
	'Uint8ClampedArray',
	'Int16Array',
	'Uint16Array',
	'Int32Array',
	'Uint32Array',
	'Float32Array',
	'Float64Array',
	'BigInt64Array',
	'BigUint64Array',
] as const;

export type TypedArrayName = (typeof TYPED_ARRAY_NAMES)[number];

/** The global constructors whose instances `serializeGraphValue` encodes; any other `new X()` is refused. */
export const SERIALIZABLE_BUILT_IN_CONSTRUCTORS: ReadonlyArray<string> = [
	'Object',
	'Array',
	'Date',
	'RegExp',
	'URL',
	'ArrayBuffer',
	'DataView',
	'Map',
	'Set',
	...TYPED_ARRAY_NAMES,
];

export type SerializedGraphPayload = {
	readonly version: GraphValueProtocolVersion;
	readonly root: SerializedSlot;
	readonly records: ReadonlyArray<SerializedRecord>;
};

export type SerializationDiagnostic = {
	readonly code: 'MARKLESS_SERIALIZE_UNSUPPORTED_VALUE';
	readonly severity: 'error';
	readonly phase: 'serialization';
	readonly title: 'Cannot serialize graph state value';
	readonly path: ReadonlyArray<string>;
	readonly statePath: string;
	readonly valueKind: string;
	readonly message: string;
	readonly why: string;
	readonly suggestions: ReadonlyArray<{ readonly message: string }>;
	readonly docsUrl: string;
};

export type SerializationResult =
	| {
			readonly ok: true;
			readonly payload: SerializedGraphPayload;
			readonly diagnostics: readonly [];
	  }
	| {
			readonly ok: false;
			readonly diagnostics: ReadonlyArray<SerializationDiagnostic>;
	  };

export { deserializeGraphValue } from './value-decode.ts';
export {
	GRAPH_VALUE_BINARY_PROTOCOL_VERSION,
	type GraphValueProtocolVersion,
} from './value-binary.ts';

export function serializeGraphValue(value: unknown): SerializationResult {
	const diagnostics: SerializationDiagnostic[] = [];
	const seen = new WeakMap<object, number>();
	const records: SerializedRecord[] = [];

	const root = encodeSlot(value, [], seen, records, diagnostics);
	if (root === undefined || diagnostics.length > 0) {
		return {
			ok: false,
			diagnostics,
		};
	}

	return {
		ok: true,
		payload: {
			version: records.some((record) => record.type === 'array-buffer')
				? GRAPH_VALUE_BINARY_PROTOCOL_VERSION
				: GRAPH_VALUE_PROTOCOL_VERSION,
			root,
			records,
		},
		diagnostics: [],
	};
}

function encodeSlot(
	value: unknown,
	path: ReadonlyArray<string>,
	seen: WeakMap<object, number>,
	records: SerializedRecord[],
	diagnostics: SerializationDiagnostic[],
): SerializedSlot | undefined {
	if (value === null) return null;
	if (typeof value === 'number') {
		return Number.isFinite(value) ? value : { $type: 'number', value: nonFiniteName(value) };
	}
	if (typeof value === 'string' || typeof value === 'boolean') return value;
	if (typeof value === 'undefined') return { $type: 'undefined' };
	if (typeof value === 'bigint') return { $type: 'bigint', value: String(value) };

	if (typeof value === 'function' || typeof value === 'symbol') {
		diagnostics.push(unsupportedDiagnostic(value, path));
		return undefined;
	}

	if (!isObject(value)) {
		diagnostics.push(unsupportedDiagnostic(value, path));
		return undefined;
	}

	if (value instanceof Date) {
		const existingId = seen.get(value);
		if (existingId !== undefined) return { $ref: existingId };

		const id = records.length;
		seen.set(value, id);
		records.push({ id, type: 'date', value: value.toISOString() });
		return { $ref: id };
	}
	if (value instanceof RegExp) {
		const existingId = seen.get(value);
		if (existingId !== undefined) return { $ref: existingId };

		const id = records.length;
		seen.set(value, id);
		records.push({ id, type: 'regexp', source: value.source, flags: value.flags });
		return { $ref: id };
	}
	if (value instanceof URL) {
		const existingId = seen.get(value);
		if (existingId !== undefined) return { $ref: existingId };

		const id = records.length;
		seen.set(value, id);
		records.push({ id, type: 'url', value: value.toString() });
		return { $ref: id };
	}

	if (value instanceof ArrayBuffer) {
		const existingId = seen.get(value);
		if (existingId !== undefined) return { $ref: existingId };

		const id = records.length;
		seen.set(value, id);
		records.push({ id, type: 'array-buffer', inline: bytesToBase64(new Uint8Array(value)) });
		return { $ref: id };
	}

	const arrayType = typedArrayName(value);
	if (arrayType) {
		const existingId = seen.get(value);
		if (existingId !== undefined) return { $ref: existingId };

		const buffer = encodeArrayBufferViewBuffer(value, path, seen, records, diagnostics);
		const id = records.length;
		seen.set(value, id);
		records.push({
			id,
			type: 'typed-array',
			arrayType,
			buffer,
			byteOffset: typedArrayByteOffset(value),
			length: typedArrayLength(value),
		});
		return { $ref: id };
	}
	if (value instanceof DataView) {
		const existingId = seen.get(value);
		if (existingId !== undefined) return { $ref: existingId };

		const buffer = encodeArrayBufferViewBuffer(value, path, seen, records, diagnostics);
		const id = records.length;
		seen.set(value, id);
		records.push({
			id,
			type: 'data-view',
			buffer,
			byteOffset: value.byteOffset,
			byteLength: value.byteLength,
		});
		return { $ref: id };
	}

	const existingId = seen.get(value);
	if (existingId !== undefined) return { $ref: existingId };

	const id = records.length;
	seen.set(value, id);

	if (Array.isArray(value)) {
		const record: Extract<SerializedRecord, { readonly type: 'array' }> = {
			id,
			type: 'array',
			items: [],
		};
		records.push(record);
		(record.items as SerializedSlot[]).push(
			...value
				.map((item, index) =>
					encodeSlot(item, [...path, String(index)], seen, records, diagnostics),
				)
				.filter(isSerializedSlot),
		);
		return { $ref: id };
	}

	if (value instanceof Map) {
		const record: Extract<SerializedRecord, { readonly type: 'map' }> = {
			id,
			type: 'map',
			entries: [],
		};
		records.push(record);
		let index = 0;
		for (const [key, item] of value) {
			const keySlot = encodeSlot(
				key,
				[...path, `mapKey:${index}`],
				seen,
				records,
				diagnostics,
			);
			const valueSlot = encodeSlot(
				item,
				[...path, `mapValue:${index}`],
				seen,
				records,
				diagnostics,
			);
			if (keySlot !== undefined && valueSlot !== undefined) {
				(record.entries as Array<readonly [SerializedSlot, SerializedSlot]>).push([
					keySlot,
					valueSlot,
				]);
			}
			index++;
		}
		return { $ref: id };
	}

	if (value instanceof Set) {
		const record: Extract<SerializedRecord, { readonly type: 'set' }> = {
			id,
			type: 'set',
			values: [],
		};
		records.push(record);
		let index = 0;
		for (const item of value) {
			const slot = encodeSlot(item, [...path, `set:${index}`], seen, records, diagnostics);
			if (slot !== undefined) (record.values as SerializedSlot[]).push(slot);
			index++;
		}
		return { $ref: id };
	}

	if (!isPlainObject(value)) {
		diagnostics.push(unsupportedDiagnostic(value, path));
		return undefined;
	}

	const record: Extract<SerializedRecord, { readonly type: 'object' }> = {
		id,
		type: 'object',
		fields: [],
	};
	records.push(record);

	for (const [key, item] of Object.entries(value)) {
		const slot = encodeSlot(item, [...path, key], seen, records, diagnostics);
		if (slot !== undefined) {
			(record.fields as Array<readonly [string, SerializedSlot]>).push([key, slot]);
		}
	}

	return { $ref: id };
}

export function nonFiniteName(value: number): NonFiniteNumberName {
	if (Number.isNaN(value)) return 'NaN';
	return value > 0 ? 'Infinity' : '-Infinity';
}

/**
 * A value printed as the JavaScript that denotes it, where JSON would print a
 * non-finite number as `null`.
 *
 * Emitted modules are JavaScript, so the name this module gives `Infinity` /
 * `-Infinity` / `NaN` denotes those values exactly. A payload with no non-finite
 * number returns `JSON.stringify`'s own bytes, and `undefined` where
 * `JSON.stringify` returns nothing.
 */
export function jsonSourceWithNonFiniteNumbers(value: unknown): string | undefined {
	let found = false;
	const json = JSON.stringify(value, (_key, entry: unknown) => {
		if (typeof entry === 'number' && !Number.isFinite(entry)) found = true;
		return entry;
	});
	if (!found) return json;

	const tokens: string[] = [];
	let placeholder = ' markless-non-finite';
	while (json !== undefined && json.includes(placeholder)) placeholder += '_';
	const tagged = JSON.stringify(value, (_key, entry: unknown) => {
		if (typeof entry !== 'number' || Number.isFinite(entry)) return entry;
		tokens.push(nonFiniteName(entry));
		return `${placeholder}${String(tokens.length - 1)}`;
	});
	if (tagged === undefined) return undefined;
	return tokens.reduce(
		(source, name, index) =>
			source.replace(JSON.stringify(`${placeholder}${String(index)}`), name),
		tagged,
	);
}

function typedArrayName(value: object): TypedArrayName | null {
	if (value instanceof Int8Array) return 'Int8Array';
	if (value instanceof Uint8Array) return 'Uint8Array';
	if (value instanceof Uint8ClampedArray) return 'Uint8ClampedArray';
	if (value instanceof Int16Array) return 'Int16Array';
	if (value instanceof Uint16Array) return 'Uint16Array';
	if (value instanceof Int32Array) return 'Int32Array';
	if (value instanceof Uint32Array) return 'Uint32Array';
	if (value instanceof Float32Array) return 'Float32Array';
	if (value instanceof Float64Array) return 'Float64Array';
	if (typeof BigInt64Array !== 'undefined' && value instanceof BigInt64Array) {
		return 'BigInt64Array';
	}
	if (typeof BigUint64Array !== 'undefined' && value instanceof BigUint64Array) {
		return 'BigUint64Array';
	}

	return null;
}

function encodeArrayBufferViewBuffer(
	value: object,
	path: ReadonlyArray<string>,
	seen: WeakMap<object, number>,
	records: SerializedRecord[],
	diagnostics: SerializationDiagnostic[],
): SerializedSlot {
	const buffer = (value as ArrayBufferView).buffer;
	if (!(buffer instanceof ArrayBuffer)) {
		diagnostics.push(unsupportedDiagnostic(buffer, [...path, 'buffer']));
		return null;
	}

	return encodeSlot(buffer, [...path, 'buffer'], seen, records, diagnostics) ?? null;
}

function typedArrayByteOffset(value: object): number {
	return (value as ArrayBufferView).byteOffset;
}

function typedArrayLength(value: object): number {
	return (value as ArrayBufferView & { readonly length: number }).length;
}

function unsupportedDiagnostic(
	value: unknown,
	path: ReadonlyArray<string>,
): SerializationDiagnostic {
	const valueKind = describeUnsupportedValue(value);
	const formattedPath = formatPath(path);
	const isClassOrHost = isObject(value) && !isPlainObject(value);

	return {
		code: 'MARKLESS_SERIALIZE_UNSUPPORTED_VALUE',
		severity: 'error',
		phase: 'serialization',
		title: 'Cannot serialize graph state value',
		path,
		statePath: formattedPath,
		valueKind,
		message: isClassOrHost
			? `Cannot serialize value at ${formattedPath} because ${valueKind} is a live host/class resource that is not durable graph state and would resume as an empty/plain object.`
			: `Cannot serialize value at ${formattedPath} because ${valueKind} values are not durable graph state.`,
		why: isClassOrHost
			? 'Serialization is for durable graph state. Host and runtime resources cannot be reconstructed from a payload during resume.'
			: 'Serialization is for durable graph state. Functions and host/runtime resources cannot be restored during resume.',
		suggestions: [
			{
				message: isClassOrHost
					? 'Keep live resources in attach={...} behaviors and store serializable connection data such as URLs and status flags in state.'
					: 'Move runtime resources into attach={...}, make the value serializable state, or derive it with computed().',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SERIALIZE_UNSUPPORTED_VALUE',
	};
}

function formatPath(path: ReadonlyArray<string>): string {
	return path.length === 0 ? '<root>' : path.join('.');
}

function isObject(value: unknown): value is object {
	return typeof value === 'object' && value !== null;
}

export function isPlainObject(value: object): boolean {
	const prototype = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
}

function describeUnsupportedValue(value: unknown): string {
	if (isObject(value)) return value.constructor?.name ?? 'object';
	return typeof value;
}

function isSerializedSlot(value: SerializedSlot | undefined): value is SerializedSlot {
	return value !== undefined;
}
