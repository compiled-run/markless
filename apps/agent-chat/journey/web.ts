// Drives agent-chat and T3 Code's own web app against one T3 Code server running the devReplay agent.
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright';
import { PROJECT_NAME, startStack, STEP_TIMEOUT, T3_CHECKOUT } from './stack.ts';

const { values } = parseArgs({
	options: {
		runs: { type: 'string', default: '1' },
		t3: { type: 'string', default: T3_CHECKOUT },
		out: { type: 'string', default: join(tmpdir(), 'agent-chat-journey') },
		keep: { type: 'boolean', default: false },
	},
});
const WIDTHS = [1280, 390] as const;

type Check = { readonly step: string; readonly width: number; readonly ok: boolean; readonly detail: string };

async function settle(page: Page): Promise<void> {
	await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
	await page.waitForTimeout(1500);
}

async function shoot(page: Page, dir: string, name: string): Promise<string> {
	const path = join(dir, `${name}.png`);
	await page.screenshot({ path, fullPage: true });
	return path;
}

async function journeyRun(index: number, browser: Browser): Promise<Check[]> {
	const shots = join(values.out, `run-${index}`);
	mkdirSync(shots, { recursive: true });
	const { appOrigin, t3Origin, t3ThreadUrl, seed, mintToken, stop } = await startStack({ t3: values.t3, keep: values.keep });
	const showcase = await seed('showcase', 'Showcase', 'Show me what you can do');
	const commandOutput = await seed('command-output', 'Command output', 'Run a command');

	const checks: Check[] = [];
	const check = (step: string, width: number, ok: boolean, detail: string) => {
		checks.push({ step, width, ok, detail });
		console.log(`${ok ? 'pass' : 'FAIL'} run ${index} ${width}px ${step}: ${detail}`);
	};
	try {
		for (const width of WIDTHS) {
			const size = { width, height: 900 };
			const ours = await (await browser.newContext({ viewport: size })).newPage();
			// Text the server sends to a reply already on screen, by reply; pieces of one message count once.
			const pieces = new Map<string, number>();
			ours.on('websocket', (socket) =>
				socket.on('framereceived', ({ payload }) => {
					const grown = new Set<string>();
					for (const delta of String(payload).matchAll(/"kind":"text-delta".*?"mirrorItemId":"([^"]+)".*?"chunk":"(.?)/g))
						if (delta[2] !== '"') grown.add(delta[1]!);
					for (const item of grown) pieces.set(item, (pieces.get(item) ?? 0) + 1);
				}),
			);
			const theirs = await (await browser.newContext({ viewport: size })).newPage();
			const shot = (step: string) => Promise.all([shoot(ours, shots, `${width}-${step}-agent-chat`), shoot(theirs, shots, `${width}-${step}-t3-web`)]);

			await ours.goto(`${appOrigin}/pair`);
			await settle(ours);
			await theirs.goto(`${t3Origin}/pair`);
			await settle(theirs);
			await shot('1-pair');
			await ours.getByLabel('Pairing token').fill(await mintToken());
			await ours.getByRole('button', { name: 'Pair' }).click();
			const paired = await ours.waitForURL(`${appOrigin}/`, { timeout: STEP_TIMEOUT }).then(
				() => true,
				() => false,
			);
			check('pairing', width, paired, paired ? 'browser-session cookie set, home page opened' : `stayed on ${ours.url()}`);
			await theirs.getByLabel('Pairing token').fill(await mintToken());
			await theirs.getByRole('button', { name: 'Continue' }).click();
			await theirs.waitForURL((url) => !url.pathname.startsWith('/pair'), { timeout: STEP_TIMEOUT }).catch(() => {});

			const listed = await ours
				.locator('[data-project] li[data-thread]')
				.nth(1)
				.waitFor({ timeout: STEP_TIMEOUT })
				.then(
					() => true,
					() => false,
				);
			const projects = (await ours.locator('[data-project-label]').allTextContents()).join(' / ');
			const threads = await ours.locator('[data-list="threads"]').innerText();
			check(
				'project section lists its threads',
				width,
				listed && projects.includes(PROJECT_NAME) && threads.includes('Showcase') && threads.includes('Command output'),
				`project labels "${projects}", threads "${threads.replaceAll('\n', ' / ')}"`,
			);
			await settle(theirs);
			await shot('2-home');

			const threadUrl = (threadId: string) => `/thread/${encodeURIComponent(threadId)}`;
			await ours.goto(`${appOrigin}${threadUrl(showcase.threadId)}`);
			const replayed = await ours
				.locator('[data-kind="assistant"] p', { hasText: 'I added clamp next to sum and the tests pass.' })
				.waitFor({ timeout: STEP_TIMEOUT })
				.then(
					() => true,
					() => false,
				);
			check('showcase thread shows replayed text', width, replayed, replayed ? 'final reply text visible' : 'reply text missing');
			await theirs.goto(t3ThreadUrl(showcase.threadId));
			await settle(theirs);
			await shot('3-showcase');

			await ours.goto(`${appOrigin}${threadUrl(commandOutput.threadId)}`);
			// T3's feed folds a settled run's work under "Worked for"; open it as a reader would.
			await ours.getByRole('button', { name: /Worked for/ }).click({ timeout: STEP_TIMEOUT });
			const commandRow = ours.locator('[data-kind="command"]', { hasText: 'process.stdout.write' });
			const outputShown = await commandRow
				.locator('[data-role="command-output"]', { hasText: '"requestId":"keep-me"' })
				.waitFor({ timeout: STEP_TIMEOUT })
				.then(
					() => true,
					() => false,
				);
			// The replayed command carries no exit code (no replay transcript records one), so the row says so.
			const exitLine = await commandRow.locator('[data-role="command-exit"]').innerText().catch(() => '');
			check(
				'command-output thread shows command, output and exit code',
				width,
				outputShown && exitLine.startsWith('Exit code: '),
				`command and output ${outputShown ? 'shown' : 'missing'}; "${exitLine}"`,
			);
			await theirs.goto(t3ThreadUrl(commandOutput.threadId));
			await settle(theirs);
			await theirs.getByRole('button', { name: /Worked for/ }).click({ timeout: 10_000 }).catch(() => {});
			await theirs.waitForTimeout(800);
			await shot('4-command-output');

			await ours.goto(`${appOrigin}/`);
			await ours.locator('[data-list="threads"] li').first().waitFor({ timeout: STEP_TIMEOUT });
			if (width < 768) {
				await ours.getByRole('link', { name: 'New thread' }).click();
				await ours.waitForURL(/\/new\//);
			}
			const composer = ours.getByLabel('Message');
			await composer.waitFor({ state: 'visible', timeout: STEP_TIMEOUT });
			await composer.fill('Show me what you can do');
			await ours.locator('button[aria-label="Send"]:not([disabled])').waitFor({ timeout: STEP_TIMEOUT });
			await theirs.goto(`${t3Origin}/`);
			await settle(theirs);
			await shot('5-compose');
			await ours.getByRole('button', { name: 'Send' }).click();
			await ours.waitForURL(/\/thread\//, { timeout: STEP_TIMEOUT });

			// Sample every assistant reply by row until the final one is marked done.
			const samples = new Map<string, number[]>();
			let done = false;
			let finalKey = '';
			const until = Date.now() + STEP_TIMEOUT;
			// A row can settle a frame before its last text, so the text has to rest too.
			let restingSince = Number.POSITIVE_INFINITY;
			while (Date.now() < until && !(done && Date.now() - restingSince > 300)) {
				const rows = await ours.locator('[data-kind="assistant"]').evaluateAll((elements) =>
					elements.map((element) => ({
						key: (element as HTMLElement).dataset.key ?? '',
						length: element.querySelector('[data-role="assistant-text"]')?.textContent?.length ?? 0,
						streaming: (element as HTMLElement).dataset.streaming === 'true',
						final: [...element.querySelectorAll('[data-md="heading"]')].some((heading) => heading.textContent?.trim() === 'Done'),
					})),
				);
				for (const row of rows) {
					const seen = samples.get(row.key) ?? [];
					if (row.length > 0 && seen.at(-1) !== row.length) {
						seen.push(row.length);
						restingSince = Date.now();
					}
					samples.set(row.key, seen);
					if (row.final && !row.streaming) {
						done = true;
						finalKey = row.key;
					}
				}
				await ours.waitForTimeout(25);
			}
			const lengths = samples.get(finalKey) ?? [];
			// The timeline names the message, the server its turn item; the rest of the id is the same.
			const sent = pieces.get(finalKey.replace(/^message:/, 'turn-item:')) ?? 0;
			const growing = lengths.length >= 2 && lengths.every((length, at) => at === 0 || length > lengths[at - 1]!);
			check(
				'new thread reply shows every piece the server sends, then done',
				width,
				done && growing && sent > 0 && lengths.length > sent,
				`${sent} pieces, lengths ${lengths.join(' → ')}${done ? ' (done)' : ' (never marked done)'}`,
			);
			const newThreadId = decodeURIComponent(new URL(ours.url()).pathname.split('/').at(-1) ?? '');
			await theirs.goto(t3ThreadUrl(newThreadId));
			await settle(theirs);
			await shot('6-reply-done');
			await ours.context().close();
			await theirs.context().close();
		}
	} finally {
		await stop();
	}
	console.log(`screenshots in ${shots}`);
	return checks;
}

const browser = await chromium.launch();
let failed = 0;
try {
	for (let index = 1; index <= Number(values.runs); index += 1) {
		const checks = await journeyRun(index, browser);
		failed += checks.filter((entry) => !entry.ok).length;
	}
} finally {
	await browser.close();
}
console.log(failed === 0 ? 'journey passed' : `journey failed: ${failed} checks`);
process.exit(failed === 0 ? 0 : 1);
