export type Reading = { readonly value: number };

const waiting = new Map<string, (reading: Reading) => void>();

/** The server answers 0 at once; in the browser each answer waits until the test gives it. */
export function ask(name: string): Promise<Reading> {
	if (typeof window === 'undefined') return Promise.resolve({ value: 0 });
	return new Promise((resolve) => waiting.set(name, resolve));
}

export const asked = () => [...waiting.keys()].sort();

export function give(name: string, value: number): void {
	waiting.get(name)!({ value });
	waiting.delete(name);
}
