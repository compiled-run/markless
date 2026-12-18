type App = { fetch(request: Request): Response | Promise<Response> };
let app: App | undefined;

export function useApp(given: App): void {
	app = given;
}

// A Node server keeps a plain timer and calls the app's own route in-process.
export async function arm(ms: number): Promise<void> {
	setTimeout(() => void app?.fetch(new Request('http://localhost/api/tick', { method: 'POST' })), ms);
}

// A Node server has no separate object.
export async function objectTokens(): Promise<null> {
	return null;
}
