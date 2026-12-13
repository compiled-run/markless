/** The global the child sets so the recorder can note how many app files a run had read when a site was entered. */
export const READS_SO_FAR = '__marklessReadsSoFar';

/** What one call inside a run made: its work, the typed arrays it wrote by where they sit in its arguments, its return. */
export type InsideRecord = {
	hits: number;
	readsBefore?: number;
	units?: number;
	returned?: unknown;
	writes?: [path: (string | number)[], values: ArrayBufferView][];
	refused?: string;
};

/**
 * The run file's recorder for calls inside a chosen call: a wrapper per call site that counts the work between entering
 * and leaving the call and reads what it changed in its arguments. Self-contained: the run file carries its source.
 */
export function insideRecorder(work: { units: number }, readsSoFar: () => number) {
	const sites = new Map<number, InsideRecord>();
	type Seen = { text: string[]; arrays: [(string | number)[], ArrayBufferView, Uint8Array][] };
	// The arguments' structure, primitives and objects by identity (`ids` spans both walks), with each array's bytes.
	const shapeOf = (args: unknown[], ids: Map<unknown, number>, readOnly: Map<number, Set<string>>): Seen | null => {
		const seen: Seen = { text: [], arrays: [] };
		const visited = new Set<unknown>();
		const visit = (value: unknown, path: (string | number)[]): boolean => {
			if (value === null || (typeof value !== 'object' && typeof value !== 'function')) {
				seen.text.push(`${path.join('.')}=${typeof value}:${String(value)}`);
				return true;
			}
			if (!ids.has(value)) ids.set(value, ids.size);
			if (visited.has(value)) {
				seen.text.push(`${path.join('.')}=#${ids.get(value)}`);
				return true;
			}
			visited.add(value);
			if (typeof value === 'function') {
				seen.text.push(`${path.join('.')}=fn#${ids.get(value)}`);
				return true;
			}
			if (ArrayBuffer.isView(value)) {
				seen.text.push(`${path.join('.')}=${value.constructor.name}#${ids.get(value)}:${value.byteLength}`);
				seen.arrays.push([path, value, new Uint8Array(value.buffer, value.byteOffset, value.byteLength).slice()]);
				return true;
			}
			if (value instanceof Map || value instanceof Set || value instanceof ArrayBuffer) return false;
			const read = path.length === 1 ? readOnly.get(path[0] as number) : undefined;
			const keys = Object.keys(value).filter((key) => !read || read.has(key));
			seen.text.push(`${path.join('.')}=#${ids.get(value)}{${keys.join(',')}}`);
			return keys.every((key) => visit((value as Record<string, unknown>)[key], [...path, key]));
		};
		return args.every((arg, index) => visit(arg, [index])) ? seen : null;
	};
	const changed = (array: ArrayBufferView, copy: Uint8Array) => {
		const now = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
		for (let index = 0; index < now.length; index++) if (now[index] !== copy[index]) return true;
		return false;
	};
	return {
		sites,
		at<A extends unknown[], R>(
			site: number,
			call: (...args: A) => R,
			readOnly: readonly (readonly [number, readonly string[]])[] = [],
		): (...args: A) => R {
			const read = new Map(readOnly.map(([argument, members]) => [argument, new Set(members)]));
			return (...args) => {
				let record = sites.get(site);
				if (!record) sites.set(site, (record = { hits: 0 }));
				if (++record.hits > 1) return call(...args);
				record.readsBefore = readsSoFar();
				const ids = new Map<unknown, number>();
				const before = shapeOf(args, ids, read);
				const from = work.units;
				const returned = call(...args);
				record.units = work.units - from;
				const after = shapeOf(args, ids, read);
				if (returned instanceof Promise) record.refused = 'it returns a promise';
				else if (!before || !after) record.refused = 'its arguments hold a Map, a Set or a bare ArrayBuffer';
				else if (before.text.join('\n') !== after.text.join('\n')) {
					const at = before.text.findIndex((line, index) => line !== after.text[index]);
					const [where, was] = (before.text[at] ?? after.text[at]!).split('=');
					const [arg, ...path] = where!.split('.');
					record.refused = `it changes its arguments other than by writing into typed arrays they hold: argument ${Number(arg) + 1}${path.length > 0 ? `, at ${path.join('.')}` : ''} (was ${was}, then ${after.text[at]?.split('=')[1] ?? 'gone'})`;
				}
				else {
					record.returned = returned;
					record.writes = before.arrays.flatMap(([path, array, copy]) =>
						changed(array, copy) ? [[path, (array as unknown as { slice(): ArrayBufferView }).slice()]] : [],
					);
				}
				return returned;
			};
		},
	};
}
