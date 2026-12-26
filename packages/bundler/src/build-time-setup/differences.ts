export type ValueDifference = { readonly count: number; readonly first: string | null };

/** How many leaves of two values differ, and the path of the first: typed array elements count one each. */
export function valueDifference(a: unknown, b: unknown): ValueDifference {
	let count = 0;
	let first: string | null = null;
	const differs = (path: string) => {
		count++;
		first ??= path;
	};
	const walk = (x: unknown, y: unknown, path: string) => {
		if (ArrayBuffer.isView(x) && ArrayBuffer.isView(y))
			return compareArrays(
				x as unknown as ArrayLike<number>,
				y as unknown as ArrayLike<number>,
				path,
				differs,
			);
		if (x instanceof Map && y instanceof Map)
			return walk(Object.fromEntries(x), Object.fromEntries(y), path);
		if (x && y && typeof x === 'object' && typeof y === 'object') {
			for (const key of new Set([...Object.keys(x), ...Object.keys(y)]))
				walk(
					(x as Record<string, unknown>)[key],
					(y as Record<string, unknown>)[key],
					`${path}.${key}`,
				);
			return;
		}
		if (!Object.is(x, y)) differs(path);
	};
	walk(a, b, 'result');
	return { count, first };
}

function compareArrays(
	x: ArrayLike<number>,
	y: ArrayLike<number>,
	path: string,
	differs: (path: string) => void,
) {
	const length = Math.max(x.length, y.length);
	for (let index = 0; index < length; index++)
		if (!Object.is(x[index], y[index])) differs(`${path}[${index}]`);
}
