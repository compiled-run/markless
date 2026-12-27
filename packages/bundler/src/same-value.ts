/** Whether two values of plain objects, arrays, maps, sets of primitives and primitives hold the same. */
export function sameValue(left: unknown, right: unknown): boolean {
	if (Object.is(left, right)) return true;
	if (typeof left !== 'object' || typeof right !== 'object' || left === null || right === null)
		return false;
	if (Object.getPrototypeOf(left) !== Object.getPrototypeOf(right)) return false;
	if (left instanceof Map && right instanceof Map)
		return (
			left.size === right.size &&
			[...left].every(([key, value]) => right.has(key) && sameValue(value, right.get(key)))
		);
	if (left instanceof Set && right instanceof Set)
		return left.size === right.size && [...left].every((value) => right.has(value));
	const keys = Object.keys(left);
	return (
		keys.length === Object.keys(right).length &&
		keys.every(
			(key) =>
				Object.hasOwn(right, key) &&
				sameValue(left[key as keyof typeof left], right[key as keyof typeof right]),
		)
	);
}
