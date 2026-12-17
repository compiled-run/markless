// Post ids the service fails for; the server keeps 'later' down, and tests set the browser's own.
export const service = { down: new Set<string>(['later']) };

export async function loadPost(id: string): Promise<string> {
	await new Promise((resolve) => setTimeout(resolve, 5));
	if (service.down.has(id)) throw new Error(`${id} offline`);
	return `${id} ready`;
}
