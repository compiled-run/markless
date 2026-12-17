import { storeUrl } from './store-url.ts';

// The app's table of due work lives outside the server, so two servers, a restart and the test all see one table.
export async function store<T>(path: string, body?: unknown): Promise<T> {
	const response = await fetch(`${storeUrl}/${path}`, {
		method: body === undefined ? 'GET' : 'POST',
		...(body !== undefined && { body: JSON.stringify(body) }),
	});
	if (!response.ok) throw new Error(`store ${path} answered ${response.status}`);
	return (await response.json()) as T;
}
