import type { Page } from '@playwright/test';
import { expect } from 'vitest';
import type { SharedApp } from '../shared-app.ts';

// A held page's data waits on api/held until the test opens its gate through api/release, so the shell always streams first.
export const gateFiles: Record<string, string> = {
	'lib/gate.ts': `type Gate = { readonly opened: Promise<void>; readonly open: () => void };
const gates = new Map<string, Gate>();
export const asked = new Map<string, number>();

export function gate(name: string): Gate {
	let found = gates.get(name);
	if (!found) {
		let open = () => {};
		const opened = new Promise<void>((done) => (open = done));
		found = { opened, open };
		gates.set(name, found);
	}
	return found;
}
`,
	'api/held.ts': `import type { EndpointHttpContext } from '@markless/router';
import { asked, gate } from '../lib/gate.ts';

export default async function held({ url }: EndpointHttpContext) {
	const name = url.searchParams.get('gate') ?? '';
	asked.set(name, (asked.get(name) ?? 0) + 1);
	await gate(name).opened;
	return Response.json(['first', 'second']);
}
`,
	'api/held-count.ts': `import type { EndpointHttpContext } from '@markless/router';
import { asked } from '../lib/gate.ts';

export default function count({ url }: EndpointHttpContext) {
	return Response.json(asked.get(url.searchParams.get('gate') ?? '') ?? 0);
}
`,
	'api/release.ts': `import type { EndpointHttpContext } from '@markless/router';
import { gate } from '../lib/gate.ts';

export default function release({ url }: EndpointHttpContext) {
	gate(url.searchParams.get('gate') ?? '').open();
	return Response.json(true);
}
`,
};

// Starts loading a held page; `release` opens its gate, which `path`'s `gate` query names.
export async function openHeld(
	app: SharedApp,
	path: string,
	run: (page: Page, release: () => Promise<void>) => Promise<void>,
) {
	const context = await app.browser().newContext({ baseURL: app.origin() });
	const gate = new URL(path, app.origin()).searchParams.get('gate');
	const release = async () => {
		await fetch(`${app.origin()}/api/release?gate=${gate}`);
	};
	try {
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(path, { waitUntil: 'commit' });
		await run(page, release);
		expect(errors).toEqual([]);
	} finally {
		await release();
		await context.close();
	}
}
