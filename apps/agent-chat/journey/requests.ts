// What a thread waits for, in agent-chat and T3 Code's own web app: approve, decline, answer by key and by click, stop.
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';
import { startStack, T3_CHECKOUT } from './stack.ts';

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
async function step(name: string, run: () => Promise<void>, page: Page): Promise<void> {
	if (failed > 0) return;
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

async function startThread(page: Page, model: string, text: string, access = 'Full access'): Promise<void> {
	await page.goto(`${stack.appOrigin}/`);
	await page.getByLabel('Replay model').selectOption(model);
	if (access !== 'Full access') {
		await permissions(page).click();
		await page.getByRole('menuitemradio', { name: access, exact: true }).click();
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
	page.on('pageerror', (error) => errors.push(error.message));
	await page.goto(`${stack.appOrigin}/pair`);
	await page.getByLabel('Pairing token').fill(await stack.mintToken());
	await page.getByRole('button', { name: 'Pair' }).click();
	await page.waitForURL(`${stack.appOrigin}/`);

	const card = page.locator('[data-approval]');
	const stopButton = page.getByRole('button', { name: 'Stop generation' });
	const idle = () => page.getByRole('button', { name: 'Send', exact: true }).waitFor();

	await step('the picked permission is the only one marked, and stays with the thread', async () => {
		await startThread(page, 'todo-list', 'List the work', 'Auto-accept edits');
		await page.getByRole('button', { name: 'Permissions: Auto-accept edits' }).waitFor();
		await permissions(page).click();
		await page.getByRole('menuitemradio').first().waitFor({ state: 'visible' });
		const marked = page.locator('[role="menuitemradio"][aria-checked="true"]');
		const names = await marked.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')));
		if (names.join() !== 'Auto-accept edits') throw new Error(`the menu marks "${names.join()}"`);
		await page.screenshot({ path: join(values.out, 'permissions-menu.png') });
		await page.keyboard.press('Escape');
	}, page);
	await step('an approval shows what it asks and leaves once approved', async () => {
		await startThread(page, 'approval', 'Write the file', 'Supervised');
		await card.getByRole('button', { name: 'Approve' }).waitFor();
		if ((await card.locator('code').first().innerText()).trim() === '') throw new Error('the card does not say what it asks for');
		await page.screenshot({ path: join(values.out, 'approval-card.png') });
		await card.getByRole('button', { name: 'Approve' }).click();
		await card.waitFor({ state: 'detached' });
		await idle();
	}, page);
	await step('declining from the keyboard also ends the wait', async () => {
		await startThread(page, 'approval', 'Write the file again', 'Supervised');
		await card.getByRole('button', { name: 'Decline' }).press('Enter');
		await card.waitFor({ state: 'detached' });
	}, page);
	await step('more approval options opens and closes', async () => {
		await startThread(page, 'approval', 'Write the file once more', 'Supervised');
		const more = card.getByRole('button', { name: 'More approval options' });
		if ((await more.count()) > 0) {
			await more.click();
			await card.locator('[popover] button').first().waitFor({ state: 'visible' });
			await page.screenshot({ path: join(values.out, 'approval-more.png') });
			await page.keyboard.press('Escape');
			await card.locator('[popover] button').first().waitFor({ state: 'hidden' });
		}
		await card.getByRole('button', { name: 'Approve' }).waitFor();
	}, page);
	await step('Stop ends a run that waits for an approval', async () => {
		await stopButton.click();
		await card.waitFor({ state: 'detached' });
		await stopButton.waitFor({ state: 'detached' });
	}, page);
	await step('a number key answers the question', async () => {
		await startThread(page, 'question', 'Ask me something');
		await page.locator('[data-question]').waitFor();
		await page.screenshot({ path: join(values.out, 'question-panel.png') });
		await page.locator('body').press('1');
		await page.locator('[data-question]').waitFor({ state: 'detached' });
	}, page);
	await step('a question that takes only a choice is answered by a click, and nothing can be typed', async () => {
		await startThread(page, 'question', 'Ask me again');
		await page.locator('[data-question]').waitFor();
		if (await page.getByLabel('Message').isEditable()) throw new Error('the message box takes text');
		await page.locator('[data-question] [aria-pressed]').nth(1).click();
		await page.locator('[data-question] [aria-pressed="true"]').waitFor();
		await page.locator('[data-question]').waitFor({ state: 'detached' });
		await idle();
		if (!(await page.getByLabel('Message').isEditable())) throw new Error('the message box stays closed after the answer');
	}, page);
	await step('Escape closes an open menu and leaves the run alone', async () => {
		await startThread(page, 'bench-stream', 'Stream while a menu is open');
		await stopButton.waitFor();
		await permissions(page).click();
		await page.getByRole('menuitemradio').first().waitFor({ state: 'visible' });
		await page.keyboard.press('Escape');
		await page.getByRole('menuitemradio').first().waitFor({ state: 'hidden' });
		await page.waitForTimeout(1000);
		if ((await stopButton.count()) === 0) throw new Error('the run stopped');
	}, page);
	await step('Escape stops a long stream', async () => {
		await startThread(page, 'bench-stream', 'Stream for a while');
		await stopButton.waitFor();
		await page.getByLabel('Message').press('Escape');
		await stopButton.waitFor({ state: 'detached' });
		await idle();
	}, page);
	await step('no error was thrown on the page', async () => {
		if (errors.length > 0) throw new Error(errors.join('; '));
	}, page);
} finally {
	await browser.close();
	await stack.stop();
}
console.log(`screenshots in ${values.out}`);
process.exitCode = failed === 0 ? 0 : 1;
