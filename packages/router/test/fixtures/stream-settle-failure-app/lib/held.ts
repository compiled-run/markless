// On the server a value here is slower than the first send: it waits until the test posts to /api/release.
type Held = { __heldValues?: Array<() => void> };
const held = ((globalThis as Held).__heldValues ??= []);

export function heldUntilReleased(): Promise<void> {
	return new Promise((done) => held.push(done));
}

export function releaseHeld(): number {
	const waiting = held.splice(0);
	for (const done of waiting) done();
	return waiting.length;
}
