// Two artifacts with the same keys and values throughout. A value that is neither plain data nor a map or set counts
// as different.
export function sameArtifact(left: unknown, right: unknown): boolean {
	if (Object.is(left, right)) return true;
	if (typeof left !== 'object' || typeof right !== 'object' || !left || !right) return false;
	if (Array.isArray(left))
		return (
			Array.isArray(right) &&
			left.length === right.length &&
			left.every((value, index) => sameArtifact(value, right[index]))
		);
	if (left instanceof Map || left instanceof Set)
		return left.constructor === right.constructor && sameArtifact([...left], [...(right as typeof left)]);
	if (Object.getPrototypeOf(left) !== Object.prototype || Object.getPrototypeOf(right) !== Object.prototype)
		return false;
	const keys = Object.keys(left);
	return (
		keys.length === Object.keys(right).length &&
		keys.every(
			(key) =>
				Object.hasOwn(right, key) &&
				sameArtifact((left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key]),
		)
	);
}
