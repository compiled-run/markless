import { heldUntilReleased } from './held.ts';

let shared: Promise<void> | undefined;

// Every value asked for before the release settles in the same microtask turn.
export function together<T>(value: T, ms: number): Promise<T> {
	shared ??= (
		typeof window === 'undefined'
			? heldUntilReleased()
			: new Promise<void>((resolve) => setTimeout(resolve, ms))
	).then(() => {
		shared = undefined;
	});
	return shared.then(() => value);
}
