/** Every component that ran in the browser since the last reset, by name. */
export const drawn: string[] = [];

export function drew(name: string): string {
	if (typeof document !== 'undefined') drawn.push(name);
	return name;
}

export async function later(value: string): Promise<string> {
	await new Promise((resolve) => setTimeout(resolve, 20));
	return `loaded ${value}`;
}
