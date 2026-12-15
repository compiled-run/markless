import type { Page, Route } from '@playwright/test';

export type HeldRequest = {
	readonly arrived: Promise<void>;
	pass(): Promise<void>;
	answer(status: number, body: unknown): Promise<void>;
};

export async function holdNextRequest(page: Page, pattern: string): Promise<HeldRequest> {
	let arrive = (_route: Route) => {};
	const route = new Promise<Route>((done) => (arrive = done));
	let taken = false;
	await page.route(pattern, async (held) => {
		if (taken) return await held.fallback();
		taken = true;
		arrive(held);
	});
	return {
		arrived: route.then(() => {}),
		async pass() {
			await (await route).continue();
		},
		async answer(status, body) {
			await (await route).fulfill({ status, json: body });
		},
	};
}
