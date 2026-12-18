import { heldUntilReleased } from './held.ts';

export async function slow<T>(value: T, ms: number): Promise<T> {
	if (typeof window === 'undefined') await heldUntilReleased();
	else {
		(window as unknown as { browserRuns: number }).browserRuns =
			((window as unknown as { browserRuns?: number }).browserRuns ?? 0) + 1;
		await new Promise((resolve) => setTimeout(resolve, ms));
	}
	return value;
}
