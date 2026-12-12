globalThis.document?.documentElement.setAttribute('data-greeting-module-ran', '');

export function greeting(count: number): string {
	return `pressed ${count}`;
}
