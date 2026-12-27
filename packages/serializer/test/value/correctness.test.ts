import { expect, test } from 'vitest';
import {
	deserializeGraphValue,
	SERIALIZABLE_BUILT_IN_CONSTRUCTORS,
	serializeGraphValue,
} from '../../src/index.ts';

class AppToken {
	constructor(readonly label: string) {}
	display(): string {
		return this.label;
	}
}

class RuntimeHandle {
	constructor(readonly url: string) {}
	close(): void {}
}
test('serializeGraphValue round-trips object fields with falsy values', () => {
	const value = {
		muted: false,
		retries: 0,
		note: '',
		fault: null,
		gap: undefined,
		active: true,
	};

	const result = serializeGraphValue(value);
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.payload.records[0]).toMatchObject({
		type: 'object',
		fields: expect.arrayContaining([
			['muted', false],
			['retries', 0],
			['note', ''],
			['fault', null],
			['gap', { $type: 'undefined' }],
			['active', true],
		]),
	});
	expect(deserializeGraphValue(result.payload)).toEqual(value);
});

test('serializeGraphValue round-trips falsy array items and collection entries', () => {
	const value = {
		list: [false, 0, '', null, undefined, true],
		map: new Map<unknown, unknown>([
			[false, 0],
			['', null],
			[undefined, false],
		]),
		set: new Set<unknown>([false, 0, '', null, undefined, true]),
	};

	const result = serializeGraphValue(value);
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	const decoded = deserializeGraphValue(result.payload) as typeof value;
	expect(decoded.list).toEqual(value.list);
	expect([...decoded.map.entries()]).toEqual([...value.map.entries()]);
	expect([...decoded.set.values()]).toEqual([...value.set.values()]);
});

test('serializeGraphValue includes false state fields in encoded records', () => {
	const result = serializeGraphValue({ drawer: { collapsed: false } });
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.payload.records).toContainEqual({
		id: 1,
		type: 'object',
		fields: [['collapsed', false]],
	});
});

test('serializeGraphValue diagnoses class and runtime resource instances', () => {
	for (const [field, value, valueKind] of [
		['token', new AppToken('abc'), 'AppToken'],
		['socket', new RuntimeHandle('wss://example.test'), 'RuntimeHandle'],
	] as const) {
		const result = serializeGraphValue({ session: { [field]: value } });
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.diagnostics[0]).toMatchObject({
			code: 'MARKLESS_SERIALIZE_UNSUPPORTED_VALUE',
			path: ['session', field],
			statePath: `session.${field}`,
			valueKind,
		});
		expect(result.diagnostics[0].message).toContain(`session.${field}`);
		expect(result.diagnostics[0].message).toContain(valueKind);
	}
});

test('every constructor the build accepts in state encodes, and a constructor outside the list does not', () => {
	const realm = globalThis as unknown as Record<string, new (...args: unknown[]) => unknown>;
	const argumentsFor: Record<string, unknown[]> = {
		URL: ['https://example.test/'],
		DataView: [new ArrayBuffer(2)],
	};
	for (const name of SERIALIZABLE_BUILT_IN_CONSTRUCTORS) {
		const value = new realm[name]!(...(argumentsFor[name] ?? []));
		expect(serializeGraphValue({ value }).ok, name).toBe(true);
	}
	expect(serializeGraphValue({ value: new AbortController() }).ok).toBe(false);
});

test('every global constructor whose instance encodes is on the list the build accepts', () => {
	const realm = globalThis as unknown as Record<string, unknown>;
	const encodes: string[] = [];
	for (const name of Object.getOwnPropertyNames(globalThis)) {
		const constructor = realm[name];
		if (typeof constructor !== 'function' || !/^[A-Z]/.test(name)) continue;
		let instance: unknown;
		try {
			instance = new (constructor as new () => unknown)();
		} catch {
			continue;
		}
		if (serializeGraphValue({ value: instance }).ok) encodes.push(name);
	}
	expect(encodes.length).toBeGreaterThan(0);
	expect(encodes.filter((name) => !SERIALIZABLE_BUILT_IN_CONSTRUCTORS.includes(name))).toEqual([]);
});

test('serializeGraphValue keeps current behavior for supported and function values', () => {
	const nullPrototype = Object.create(null) as Record<string, unknown>;
	nullPrototype.ready = true;
	const supported = {
		plain: { ready: true },
		nullPrototype,
		when: new Date('2026-07-04T00:00:00.000Z'),
		pairs: new Map([[1, 'one']]),
		tags: new Set(['a']),
		bytes: new Uint8Array([1, 2, 3]),
	};

	const result = serializeGraphValue(supported);
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	const decoded = deserializeGraphValue(result.payload) as typeof supported;
	expect(decoded.plain).toEqual(supported.plain);
	expect(decoded.nullPrototype).toEqual({ ready: true });
	expect(decoded.when).toEqual(supported.when);
	expect([...decoded.pairs]).toEqual([...supported.pairs]);
	expect([...decoded.tags]).toEqual([...supported.tags]);
	expect([...decoded.bytes]).toEqual([...supported.bytes]);

	const functionResult = serializeGraphValue({ session: { socket: () => undefined } });
	expect(functionResult.ok).toBe(false);
	if (functionResult.ok) return;
	expect(functionResult.diagnostics[0]).toMatchObject({
		code: 'MARKLESS_SERIALIZE_UNSUPPORTED_VALUE',
		path: ['session', 'socket'],
		valueKind: 'function',
	});
});

test('a decoded "__proto__" key is an own field and never replaces the object prototype', async () => {
	const { deserializeGraphValueForClient } = await import('../../src/value-decode-client.ts');
	const fromRequestBody = JSON.parse('{"profile":{"__proto__":{"admin":true},"name":"ada"}}');
	const encoded = serializeGraphValue(fromRequestBody);
	expect(encoded.ok).toBe(true);
	if (!encoded.ok) return;
	for (const decoded of [
		deserializeGraphValue(encoded.payload),
		await deserializeGraphValueForClient(encoded.payload),
	]) {
		const profile = (decoded as { profile: Record<string, unknown> }).profile;
		expect(Object.getPrototypeOf(profile)).toBe(Object.prototype);
		expect(profile.admin).toBeUndefined();
		expect(Object.keys(profile)).toEqual(['__proto__', 'name']);
		expect(Object.getOwnPropertyDescriptor(profile, '__proto__')?.value).toEqual({ admin: true });
	}
});
