const waiting = new Map<string, { resolve: (text: string) => void; reject: (error: Error) => void }>();

export const asked: string[] = [];

/** Loads until the test answers it. */
export function ask(name: string): Promise<{ readonly text: string }> {
	asked.push(name);
	return new Promise((resolve, reject) => {
		waiting.set(name, { resolve: (text) => resolve({ text }), reject });
	});
}

export function isWaiting(name: string): boolean {
	return waiting.has(name);
}

export function answer(name: string, text: string): void {
	waiting.get(name)!.resolve(text);
	waiting.delete(name);
}

export function fail(name: string, message: string): void {
	waiting.get(name)!.reject(new Error(message));
	waiting.delete(name);
}

export function reset(): void {
	asked.length = 0;
	waiting.clear();
}
