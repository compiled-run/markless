export const askedLater: string[] = [];

export function later(name: string): Promise<{ readonly text: string }> {
	askedLater.push(name);
	return new Promise((resolve) => setTimeout(() => resolve({ text: name }), 30));
}
