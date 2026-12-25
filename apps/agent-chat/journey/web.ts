// Drives agent-chat and T3 Code's own web app against one T3 Code server running the devReplay agent.
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright';
import { pickModel } from './model-picker.ts';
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
			// When the server sent text to a reply already on screen, by reply; pieces of one message count once.
			const pieces = new Map<string, number[]>();
			ours.on('websocket', (socket) =>
				socket.on('framereceived', ({ payload }) => {
					const grown = new Set<string>();
					for (const delta of String(payload).matchAll(/"kind":"text-delta".*?"mirrorItemId":"([^"]+)".*?"chunk":"(.?)/g))
						if (delta[2] !== '"') grown.add(delta[1]!);
					for (const item of grown) pieces.set(item, [...(pieces.get(item) ?? []), performance.now()]);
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
				.locator('li[data-thread]')
				.nth(1)
				.waitFor({ timeout: STEP_TIMEOUT })
				.then(
					() => true,
					() => false,
				);
			const projects = (await ours.locator('.thread-project').allTextContents()).join(' / ');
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
			const commandRow = ours.locator('[data-kind="step"]', { hasText: 'node' }).first();
			const isQuiet = (await ours.locator('[data-role="command-output"]').count()) === 0;
			await commandRow.getByRole('button').click({ timeout: STEP_TIMEOUT });
			const outputShown = await commandRow
				.locator('[data-role="command-output"]', { hasText: '"requestId":"keep-me"' })
				.waitFor({ timeout: STEP_TIMEOUT })
				.then(
					() => true,
					() => false,
				);
			const commandShown = await commandRow.locator('[data-role="command-input"]').innerText().catch(() => '');
			check(
				'a command is one line until it is pressed, then shows itself and its output',
				width,
				isQuiet && outputShown && commandShown.includes('process.stdout.write'),
				`${isQuiet ? 'one line first' : 'output open from the start'}; output ${outputShown ? 'shown' : 'missing'}; "${commandShown.slice(0, 40)}"`,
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
				await ours.waitForURL(/\/new(\/|$)/);
			}
			const composer = ours.getByLabel('Message', { exact: true });
			await composer.waitFor({ state: 'visible', timeout: STEP_TIMEOUT });
			// A new thread starts with the last thread's model, as T3's does; the pieces counted below are the showcase's.
			await pickModel(ours, 'Showcase');
			await composer.fill('Show me what you can do');
			await ours.locator('button[aria-label="Send"]:not([disabled])').waitFor({ timeout: STEP_TIMEOUT });
			await theirs.goto(`${t3Origin}/`);
			await settle(theirs);
			await shot('5-compose');
			await ours.getByRole('button', { name: 'Send' }).click();
			await ours.waitForURL(/\/thread\//, { timeout: STEP_TIMEOUT });

			// Every length a reply had on the page, read at each change: looking from outside misses a piece on a busy machine.
			await ours.evaluate(() => {
				const page = window as Window & { lengthsSeen?: Record<string, number[]> };
				const all: Record<string, number[]> = {};
				page.lengthsSeen = all;
				const look = () => {
					for (const row of document.querySelectorAll<HTMLElement>('[data-kind="assistant"]')) {
						const length = row.querySelector('[data-role="assistant-text"]')?.textContent?.length ?? 0;
						const seen = (all[row.dataset.key ?? ''] ??= []);
						if (length > 0 && seen.at(-1) !== length) seen.push(length);
					}
				};
				look();
				new MutationObserver(look).observe(document.body, { subtree: true, childList: true, characterData: true });
			});
			const finished = ours.locator('[data-kind="assistant"]:not([data-streaming="true"])').filter({ has: ours.locator('[data-md="heading"]', { hasText: /^\s*Done\s*$/ }) });
			const done = await finished.first().waitFor({ timeout: STEP_TIMEOUT }).then(() => true, () => false);
			// A row can settle a frame before its last text.
			await ours.waitForTimeout(400);
			const finalKey = done ? ((await finished.last().getAttribute('data-key')) ?? '') : '';
			const samples = await ours.evaluate(() => (window as Window & { lengthsSeen?: Record<string, number[]> }).lengthsSeen ?? {});
			const lengths = samples[finalKey] ?? [];
			// The timeline names the message, the server its turn item; the rest of the id is the same.
			const arrived = pieces.get(finalKey.replace(/^message:/, 'turn-item:')) ?? [];
			// Two that arrive within one frame are drawn together.
			const gaps = arrived.slice(1).map((at, before) => Math.round(at - arrived[before]!));
			const sent = arrived.length - gaps.filter((gap) => gap <= 17).length;
			const growing = lengths.length >= 2 && lengths.every((length, at) => at === 0 || length > lengths[at - 1]!);
			check(
				'new thread reply shows every piece the server sends, then done',
				width,
				done && growing && sent > 0 && lengths.length > sent,
				`${arrived.length} pieces, ${gaps.join(' and ')} ms apart, lengths ${lengths.join(' → ')}${done ? ' (done)' : ' (never marked done)'}`,
			);
			const newThreadId = decodeURIComponent(new URL(ours.url()).pathname.split('/').at(-1) ?? '');
			await theirs.goto(t3ThreadUrl(newThreadId));
			await settle(theirs);
			await shot('6-reply-done');

			// What the reader sees from the press on: every frame's rows after their message.
			await composer.fill('Once more');
			await ours.evaluate(() => {
				const seen: string[] = [];
				const page = window as Window & { framesSeen?: string[] };
				page.framesSeen = seen;
				const look = () => {
					const rows = [...document.querySelectorAll<HTMLElement>('ol.conversation-column > li')];
					const mine = rows.findLastIndex((row) => row.dataset.kind === 'user');
					if (rows[mine]?.querySelector('[data-role="user-text"] [data-md="p"]')?.textContent === 'Once more') {
						const mark = document.querySelector('.thread-mark[data-tone="busy"]')?.textContent?.replaceAll(/\s|\d+s/g, '') ?? '';
						const now = `${mark}|${rows.slice(mine + 1).map((row) => `${row.dataset.kind}:${row.querySelector('[data-role="step"]')?.textContent ?? ''}`).join(' ')}`;
						if (seen.at(-1) !== now) seen.push(now);
					}
					requestAnimationFrame(look);
				};
				look();
			});
			await ours.locator('button[aria-label="Send"]:not([disabled])').click({ timeout: STEP_TIMEOUT });
			const isOver = () => {
				const rows = [...document.querySelectorAll<HTMLElement>('ol.conversation-column > li')];
				const mine = rows.findLastIndex((row) => row.dataset.kind === 'user');
				return rows[mine]?.querySelector('[data-role="user-text"] [data-md="p"]')?.textContent === 'Once more' && rows.slice(mine + 1).some((row) => row.dataset.kind === 'fold');
			};
			await ours.waitForFunction(isOver, undefined, { timeout: STEP_TIMEOUT }).catch(() => {});
			const frames = await ours.evaluate(() => (window as Window & { framesSeen?: string[] }).framesSeen ?? []);
			const has = (part: string) => frames.some((frame) => frame.includes(part));
			check(
				'a run says so in every frame, from the message to the end, with its steps and a mark on its thread',
				width,
				frames.length > 3 && frames.every((frame) => /\|(working|fold):/.test(frame)) && has('Tasks 1/3') && has('Read demo') && (width < 768 || has('Working|working')),
				`${frames.length} different frames; first "${frames[0]}"; without a sign: ${frames.filter((frame) => !/\|(working|fold):/.test(frame)).join(' // ') || 'none'}`,
			);
			if (width >= 768) {
				const lit = () => ours.locator('[data-list="threads"] [aria-current="page"]').count();
				const before = await lit();
				await ours.getByRole('link', { name: 'New thread' }).click();
				await ours.waitForURL(/\/new(\/|$)/);
				const isWriting = await ours.waitForFunction(() => document.activeElement?.getAttribute('name') === 'message', undefined, { timeout: STEP_TIMEOUT }).then(() => true, () => false);
				const listed = await ours.waitForFunction(() => document.querySelector('[data-list="threads"] [data-thread]') !== null, undefined, { timeout: STEP_TIMEOUT }).then(() => true, () => false);
				check('the sidebar still lists the threads after a link', width, listed, listed ? 'threads listed' : 'the list is empty');
				check('a new thread lights no thread and starts in the message box', width, before === 1 && (await lit()) === 0 && isWriting, `${before} lit before, ${await lit()} after; ${isWriting ? 'message box focused' : 'focus elsewhere'}`);
			}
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
