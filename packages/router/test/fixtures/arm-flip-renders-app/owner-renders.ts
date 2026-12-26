// Counts the runs of an owner's body; in the browser only a page render runs one.
export function ownerRendered(): string {
	const counted = globalThis as { ownerRenders?: number };
	counted.ownerRenders = (counted.ownerRenders ?? 0) + 1;
	return 'rendered';
}
