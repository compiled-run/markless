// What a thread waits for, in agent-chat and T3 Code's own web app: approve, decline, answer by key and by click, stop.
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';
import { startStack, T3_CHECKOUT, STEP_TIMEOUT as START_TIMEOUT } from './stack.ts';

const STEP_TIMEOUT = 15_000;
const { values } = parseArgs({
	options: {
		t3: { type: 'string', default: T3_CHECKOUT },
		out: { type: 'string', default: join(tmpdir(), 'agent-chat-requests') },
		keep: { type: 'boolean', default: false },
	},
});
mkdirSync(values.out, { recursive: true });
let failed = 0;
const stack = await startStack({ t3: values.t3, keep: values.keep });
const browser = await chromium.launch();

// The steps follow each other, so the first failure ends the journey.
let current = 'pairing';
async function step(name: string, run: () => Promise<void>, page: Page): Promise<void> {
	if (failed > 0) return;
	current = name;
	try {
		await run();
		console.log(`pass ${name}`);
	} catch (error) {
		failed += 1;
		console.log(`FAIL ${name}: ${(error instanceof Error ? error.message : String(error)).split('\n').slice(0, 3).join(' ')}`);
	}
	await page.screenshot({ path: join(values.out, `${name.replaceAll(/[^a-z0-9]+/gi, '-')}.png`) });
}

const permissions = (page: Page) => page.getByRole('button', { name: /^Permissions: / });

/** Picks a model by typing its name, as a reader would. */
async function pickModel(page: Page, name: string): Promise<void> {
	await page.getByRole('button', { name: /^Model: (?!Choose model)/ }).click();
	await page.getByRole('combobox', { name: 'Search models' }).fill(name);
	await page.getByRole('option', { name: new RegExp(`^${name}`) }).waitFor();
	await page.getByRole('combobox', { name: 'Search models' }).press('Enter');
	await page.getByRole('button', { name: `Model: ${name}`, exact: true }).waitFor();
	await closePicker(page);
}

/** The picker stays open after a pick, for the effort levels. */
async function closePicker(page: Page): Promise<void> {
	await page.keyboard.press('Escape');
	await page.getByRole('combobox', { name: 'Search models' }).waitFor({ state: 'hidden' });
}

/** The permissions menu in the picker's footer, which is there in every mode. */
async function openPermissions(page: Page): Promise<void> {
	await page.getByRole('button', { name: /^Model: (?!Choose model)/ }).click();
	await page.locator('.model-picker').getByRole('button', { name: /^Permissions/ }).click();
	await page.getByRole('menuitemradio').first().waitFor();
}

async function startThread(
	page: Page,
	model: string,
	text: string,
	access = 'Full access',
): Promise<void> {
	await page.goto(`${stack.appOrigin}/`);
	await pickModel(page, model);
	if (access !== 'Full access') {
		await openPermissions(page);
		await page.getByRole('menuitemradio', { name: access, exact: true }).click();
		await page.keyboard.press('Escape');
		await page.getByRole('menuitemradio').first().waitFor({ state: 'hidden' });
		await closePicker(page);
		await page.getByRole('button', { name: `Permissions: ${access}` }).waitFor();
	}
	await page.getByLabel('Message').fill(text);
	await page.getByRole('button', { name: 'Send', exact: true }).click();
	await page.waitForURL(/\/thread\//, { timeout: STEP_TIMEOUT });
}

try {
	const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
	context.setDefaultTimeout(STEP_TIMEOUT);
	const page = await context.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => {
		errors.push(`${error.message} (during: ${current})`);
		console.log(`page error during "${current}": ${error.stack ?? error.message}`);
	});
	await page.goto(`${stack.appOrigin}/pair`);
	await page.getByLabel('Pairing token').fill(await stack.mintToken());
	await page.getByRole('button', { name: 'Pair' }).click();
	// The first page of a new dev server waits for the whole app to compile, so it gets the server's start-up time.
	await page.waitForURL(`${stack.appOrigin}/`, { timeout: START_TIMEOUT }).catch(async () => {
		throw new Error(
			`pairing never left the page, which says: ${(await page.locator('main').innerText()).slice(0, 300)} ${errors.join('; ')}`,
		);
	});

	const card = page.locator('[data-approval]');
	const stopButton = page.getByRole('button', { name: 'Stop generation' });
	const idle = () => page.getByRole('button', { name: 'Send', exact: true }).waitFor();

	await step(
		'the picked permission is the only one marked, and stays with the thread',
		async () => {
			await startThread(page, 'Plan and reads', 'List the work', 'Auto-accept edits');
			await page.getByRole('button', { name: 'Permissions: Auto-accept edits' }).waitFor();
			await permissions(page).click();
			await page.getByRole('menuitemradio').first().waitFor({ state: 'visible' });
			const marked = page.getByRole('menuitemradio', { checked: true });
			const names = await marked.evaluateAll((items) =>
				items.map((item) => item.getAttribute('aria-label')),
			);
			if (names.join() !== 'Auto-accept edits')
				throw new Error(`the menu marks "${names.join()}"`);
			await page.screenshot({ path: join(values.out, 'permissions-menu.png') });
			await page.keyboard.press('Escape');
		},
		page,
	);
	await step(
		'an approval shows what it asks and leaves once approved',
		async () => {
			await startThread(page, 'Write approval', 'Write the file', 'Supervised');
			await card.getByRole('button', { name: 'Approve' }).waitFor();
			if ((await card.locator('code').first().innerText()).trim() === '')
				throw new Error('the card does not say what it asks for');
			await page.screenshot({ path: join(values.out, 'approval-card.png') });
			await card.getByRole('button', { name: 'Approve' }).click();
			await card.waitFor({ state: 'detached' });
			await idle();
		},
		page,
	);
	await step(
		'declining from the keyboard also ends the wait',
		async () => {
			await startThread(page, 'Write approval', 'Write the file again', 'Supervised');
			await card.getByRole('button', { name: 'Decline' }).press('Enter');
			await card.waitFor({ state: 'detached' });
		},
		page,
	);
	await step(
		'more approval options opens and closes',
		async () => {
			await startThread(page, 'Write approval', 'Write the file once more', 'Supervised');
			const more = card.getByRole('button', { name: 'More approval options' });
			if ((await more.count()) > 0) {
				await more.click();
				await card.locator('[popover] button').first().waitFor({ state: 'visible' });
				await page.screenshot({ path: join(values.out, 'approval-more.png') });
				await page.keyboard.press('Escape');
				await card.locator('[popover] button').first().waitFor({ state: 'hidden' });
			}
			await card.getByRole('button', { name: 'Approve' }).waitFor();
		},
		page,
	);
	await step(
		'Stop ends a run that waits for an approval',
		async () => {
			await stopButton.click();
			await card.waitFor({ state: 'detached' });
			await stopButton.waitFor({ state: 'detached' });
		},
		page,
	);
	await step(
		'a number key answers the question',
		async () => {
			await startThread(page, 'Question', 'Ask me something');
			await page.locator('[data-question]').waitFor();
			await page.screenshot({ path: join(values.out, 'question-panel.png') });
			await page.locator('body').press('1');
			await page.locator('[data-question]').waitFor({ state: 'detached' });
		},
		page,
	);
	await step(
		'a question that takes only a choice is answered by a click, and nothing can be typed',
		async () => {
			await startThread(page, 'Question', 'Ask me again');
			await page.locator('[data-question]').waitFor();
			if (await page.getByLabel('Message').isEditable())
				throw new Error('the message box takes text');
			await page.locator('[data-question] [aria-pressed]').nth(1).click();
			await page.locator('[data-question] [aria-pressed="true"]').waitFor();
			await page.locator('[data-question]').waitFor({ state: 'detached' });
			await idle();
			if (!(await page.getByLabel('Message').isEditable()))
				throw new Error('the message box stays closed after the answer');
		},
		page,
	);
	await step(
		'Escape closes an open menu and leaves the run alone',
		async () => {
			await startThread(page, 'Long stream', 'Stream while a menu is open');
			await stopButton.waitFor();
			await openPermissions(page);
			await page.keyboard.press('Escape');
			await page.getByRole('menuitemradio').first().waitFor({ state: 'hidden' });
			await closePicker(page);
			await page.waitForTimeout(1000);
			if ((await stopButton.count()) === 0) throw new Error('the run stopped');
		},
		page,
	);
	await step(
		'Escape stops a long stream',
		async () => {
			await startThread(page, 'Long stream', 'Stream for a while');
			await stopButton.waitFor();
			await page.getByLabel('Message').press('Escape');
			await stopButton.waitFor({ state: 'detached' });
			await idle();
		},
		page,
	);
	await step(
		'the model picker works from the keyboard, keeps favorites, and stays with the thread',
		async () => {
			await page.goto(`${stack.appOrigin}/`);
			const trigger = page.getByRole('button', { name: /^Model: (?!Choose model)/ });
			const search = page.getByRole('combobox', { name: 'Search models' });
			await pickModel(page, 'Showcase');
			await trigger.click();
			await search.press('ArrowDown');
			await search.press('ArrowDown');
			await search.press('Enter');
			await page
				.getByRole('button', { name: 'Model: Write approval', exact: true })
				.waitFor();
			await closePicker(page);
			await trigger.click();
			await page.getByRole('option', { name: /^Question/ }).hover();
			await page
				.getByRole('option', { name: /^Question/ })
				.getByRole('button', { name: 'Add to favorites' })
				.click();
			await page
				.getByRole('option', { name: /^Question/ })
				.getByRole('button', { name: 'Remove from favorites' })
				.waitFor();
			await page.keyboard.press('Escape');
			await search.waitFor({ state: 'hidden' });
			await trigger.click();
			await page.screenshot({ path: join(values.out, 'model-favorites.png') });
			if ((await page.getByRole('option').count()) !== 1)
				throw new Error('the picker does not open on the favorites');
			await search.press('Enter');
			await page.getByRole('button', { name: 'Model: Question', exact: true }).waitFor();
			await closePicker(page);
			await page.getByLabel('Message').fill('Keep this model');
			await page.getByRole('button', { name: 'Send', exact: true }).click();
			await page.waitForURL(/\/thread\//);
			await page.getByRole('button', { name: 'Model: Question', exact: true }).waitFor();
			await page.locator('[data-question]').waitFor();
			await page.locator('body').press('1');
			await idle();
		},
		page,
	);
	await step(
		'going from thread to thread lists every thread once',
		async () => {
			const threads = page.locator('li[data-thread]');
			const ids = await threads.evaluateAll((rows) =>
				rows.map((row) => row.getAttribute('data-thread')),
			);
			for (const id of ids.slice(0, 4)) {
				await page.locator(`li[data-thread="${id}"] a`).click();
				await page.waitForURL(`**/thread/${id}`);
				await page.locator(`li[data-thread="${id}"] a[aria-current="page"]`).waitFor();
				await page.waitForTimeout(500);
				const now = await threads.count();
				if (now !== ids.length)
					throw new Error(`${now} threads are listed, not ${ids.length}`);
			}
		},
		page,
	);
	await step(
		'no error was thrown on the page',
		async () => {
			if (errors.length > 0) throw new Error(errors.join('; '));
		},
		page,
	);
} finally {
	await browser.close();
	await stack.stop();
}
console.log(`screenshots in ${values.out}`);
process.exitCode = failed === 0 ? 0 : 1;
