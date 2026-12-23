import { expect } from 'vitest';

/** The server refuses to build `page` (a 500, not a missing file), and no error screen covers the page that hosts every test's iframe. */
export async function refusedWithoutErrorScreen(page: URL): Promise<void> {
	expect((await fetch(page)).status).toBe(500);
	// The error screen would arrive over the dev server's socket, after the response.
	await new Promise((resolve) => setTimeout(resolve, 500));
	const screens = hostDocuments().flatMap((doc) => Array.from(doc.querySelectorAll('vite-error-overlay')));
	expect(screens).toEqual([]);
}

function hostDocuments(): Document[] {
	const found: Document[] = [];
	let frame: Window | null = window;
	// Cross-origin ancestors throw on `.document`; stop at the first one.
	while (frame) {
		try {
			found.push(frame.document);
		} catch {
			break;
		}
		const up: Window = frame.parent;
		frame = up === frame ? null : up;
	}
	return found;
}
