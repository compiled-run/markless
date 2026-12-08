// The phone journey (phone.json) on the web column: agent-chat's dev server against the T3 Code server at app.json's origin,
// at a phone's size, each step's look matched as the ladder's web column matches it.
import { execFile, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { chromium, type Locator, type Page } from 'playwright';
import { describeText, selector, type LadderStep, type LadderText } from '../../../packages/mobile/proofs/ladder.ts';

const run = promisify(execFile);
const app = dirname(dirname(fileURLToPath(import.meta.url)));
const config = JSON.parse(readFileSync(join(app, 'app.json'), 'utf8')) as { origin: string };
const { values } = parseArgs({
	options: {
		t3: { type: 'string', default: join(process.env.HOME ?? '', 'src/t3code') },
		// The running server's --base-dir and HOME, where `t3 pair` mints a token for it.
		base: { type: 'string', default: '/tmp/agent-chat-t3-3773/base' },
		home: { type: 'string', default: '/tmp/agent-chat-t3-3773/home' },
	},
});
const PHONE = { width: 402, height: 778 };
const STEP_TIMEOUT = 30_000;
const journey = JSON.parse(readFileSync(join(app, 'journey/phone.json'), 'utf8')) as { readonly steps: readonly LadderStep[] };

const freePort = () =>
	new Promise<number>((resolve, reject) => {
		const server = createServer();
		server.once('error', reject);
		server.listen(0, '127.0.0.1', () => {
			const address = server.address();
			server.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
		});
	});

const named = (text: LadderText): string | RegExp => (typeof text === 'string' ? text : new RegExp(selector(text), 's'));
const shown = (page: Page, given: LadderText): Locator => {
	const text = named(given);
	return page
		.getByText(text, { exact: true })
		.or(page.getByLabel(text, { exact: true }))
		.or(page.getByRole('button', { name: text, exact: true }))
		.or(page.getByRole('link', { name: text, exact: true }));
};
const onScreen = (page: Page, text: LadderText): Promise<number> =>
	shown(page, text).evaluateAll(async (elements) => {
		const seen = await Promise.all(
			elements.map(
				(element) =>
					new Promise<boolean>((resolve) => {
						if (!element.checkVisibility({ visibilityProperty: true })) return resolve(false);
						const observer = new IntersectionObserver(([entry]) => {
							observer.disconnect();
							resolve(entry!.intersectionRect.width * entry!.intersectionRect.height > 0);
						});
						observer.observe(element);
					}),
			),
		);
		return seen.filter(Boolean).length;
	});
const typedField = (page: Page, name: string): Locator => page.getByRole('textbox', { name, exact: true });

async function mismatches(page: Page, step: LadderStep): Promise<string[]> {
	const failed: string[] = [];
	for (const text of step.visible) if ((await onScreen(page, text)) === 0) failed.push(`${describeText(text)} is not on screen`);
	for (const text of step.absent ?? []) if ((await onScreen(page, text)) > 0) failed.push(`${describeText(text)} is on screen`);
	return failed;
}

const token = async (): Promise<string> => {
	const printed = (
		await run(process.execPath, ['apps/server/src/bin.ts', 'pair', '--base-dir', values.base], {
			cwd: values.t3,
			env: { HOME: values.home, PATH: `${dirname(process.execPath)}:/usr/bin:/bin` },
		})
	).stdout;
	const line = printed.split('\n').find((entry) => entry.startsWith('Token:'));
	if (line === undefined) throw new Error('t3 pair printed no token');
	return line.slice('Token:'.length).trim();
};

const port = await freePort();
const dev = spawn(join(app, 'node_modules/.bin/vp'), ['dev', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
	cwd: app,
	env: { ...process.env, AGENT_CHAT_SERVER: config.origin },
	detached: true,
	stdio: 'ignore',
});
const stop = () => {
	try {
		process.kill(-dev.pid!, 'SIGTERM');
	} catch {}
};
process.on('exit', stop);
const origin = `http://127.0.0.1:${port}`;
let failures = 0;
const browser = await chromium.launch();
try {
	const until = Date.now() + 60_000;
	for (;;) {
		try {
			if ((await fetch(`${origin}/pair`)).status < 500) break;
		} catch {}
		if (Date.now() > until) throw new Error(`${origin} never answered`);
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	const page = await (await browser.newContext({ viewport: PHONE })).newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${origin}/pair`);
	const pairing = await token();
	for (const [index, step] of journey.steps.entries()) {
		const action = step.do;
		if (action && 'tap' in action) {
			const target = page.getByRole('button', { name: named(action.tap), exact: true }).or(page.getByRole('link', { name: named(action.tap), exact: true })).or(shown(page, action.tap));
			await target.first().click({ timeout: STEP_TIMEOUT });
		} else if (action && 'type' in action) {
			const field = typedField(page, action.type.field);
			await field.fill('');
			await field.pressSequentially(action.type.text.replaceAll('${T3_PAIRING_TOKEN}', pairing));
		} else if (action) throw new Error(`step ${index}: the web column of this journey does not do ${Object.keys(action).join(', ')}`);
		// Every look of a step at one moment, polled as Maestro waits for a view.
		const deadline = Date.now() + STEP_TIMEOUT;
		let failed = await mismatches(page, step);
		while (failed.length > 0 && Date.now() < deadline) {
			await page.waitForTimeout(200);
			failed = await mismatches(page, step);
		}
		const what = action ? Object.keys(action)[0] : 'launch';
		console.log(`${failed.length === 0 ? 'pass' : 'FAIL'} step ${index} (${what})${failed.length === 0 ? '' : `: ${failed.join('; ')}`}`);
		if (failed.length > 0) {
			failures += 1;
			break;
		}
	}
	if (errors.length > 0) {
		failures += 1;
		console.log(`FAIL page errors: ${errors.join('; ')}`);
	}
} finally {
	await browser.close();
	stop();
}
process.exit(failures === 0 ? 0 : 1);
