// Terminals against T3 Code's own server: a real shell, only ever in a throwaway folder.
import { existsSync, mkdirSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { startStack, T3_CHECKOUT, STEP_TIMEOUT as START_TIMEOUT } from './stack.ts';

const { values } = parseArgs({
	options: {
		t3: { type: 'string', default: T3_CHECKOUT },
		out: { type: 'string', default: join(tmpdir(), 'agent-chat-terminal') },
		keep: { type: 'boolean', default: false },
	},
});
mkdirSync(values.out, { recursive: true });
let failed = 0;
const stack = await startStack({ t3: values.t3, keep: values.keep });
const browser = await chromium.launch();

try {
	const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
	context.setDefaultTimeout(15_000);
	const page = await context.newPage();
	const errors: string[] = [];
	let current = 'pairing';
	page.on('pageerror', (error) => {
		errors.push(`${error.message} (during: ${current})`);
		console.log(`page error during "${current}": ${error.stack ?? error.message}`);
	});
	const step = async (name: string, run: () => Promise<void>) => {
		if (failed > 0) return;
		current = name;
		try {
			await run();
			console.log(`pass ${name}`);
		} catch (error) {
			failed += 1;
			console.log(`FAIL ${name}: ${(error instanceof Error ? error.message : String(error)).split('\n').slice(0, 24).join(' ')}`);
		}
		await page.screenshot({ path: join(values.out, `${name.replaceAll(/[^a-z0-9]+/gi, '-')}.png`) });
	};

	await page.goto(`${stack.appOrigin}/pair`);
	await page.getByLabel('Pairing token').fill(await stack.mintToken());
	await page.getByRole('button', { name: 'Pair' }).click();
	await page.waitForURL(`${stack.appOrigin}/`, { timeout: START_TIMEOUT });

	await page.getByLabel('Message', { exact: true }).waitFor();
	const { threadId } = await stack.seed('showcase', 'Terminals', 'Show me');
	await page.goto(`${stack.appOrigin}/thread/${encodeURIComponent(threadId)}`);

	const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
	const drawer = page.getByRole('complementary', { name: 'Terminal', exact: true });
	const toggle = page.getByRole('button', { name: 'Toggle terminal drawer' }).filter({ visible: true });
	const pane = (name: string) => drawer.getByRole('group', { name, exact: true });
	const list = drawer.getByRole('list', { name: 'Terminals' });
	const action = (name: string) => drawer.getByRole('group', { name: 'Terminal actions' }).getByRole('button', { name: new RegExp(`^${name}`) });
	const dialog = page.getByRole('alertdialog', { name: /^Close terminal/ });
	const typing = () => page.waitForFunction(() => document.activeElement?.classList.contains('t3-ghostty-input'));
	const inMessageBox = () => page.waitForFunction(() => (document.activeElement as HTMLTextAreaElement | null)?.name === 'message');
	const equal = (actual: unknown, expected: unknown) => {
		if (actual !== expected) throw new Error(`expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
	};
	// The shell itself answers: what it printed is drawn on a canvas, so the folder is read instead.
	const made = async (path: string) => {
		const until = Date.now() + 15_000;
		while (!existsSync(join(stack.project, path)) && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 100));
		equal(existsSync(join(stack.project, path)), true);
	};
	const run = async (command: string) => {
		await typing();
		await page.keyboard.type(`${command}\n`);
	};

	await step('the button opens a shell in the project folder, ready to type', async () => {
		await page.waitForFunction(() => [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Toggle terminal drawer"]')].some((each) => !each.disabled), undefined, { timeout: START_TIMEOUT });
		await toggle.click();
		await pane('Terminal 1').locator('canvas').waitFor({ timeout: START_TIMEOUT });
		await run('touch "in-$(basename "$PWD")"');
		await made('in-demo-project');
		equal(realpathSync(stack.project).endsWith('/demo-project'), true);
	});

	await step('splitting beside and a new terminal are listed by group', async () => {
		await page.keyboard.press(`${mod}+d`);
		await pane('Terminal 2').waitFor();
		await run('touch from-two');
		await made('from-two');
		await page.keyboard.press(`${mod}+n`);
		// Typed at once: what comes before the shell runs must still reach it.
		await pane('Terminal 3').waitFor();
		await run('touch from-three');
		await made('from-three');
		equal((await list.innerText()).replaceAll(/\s+/g, ' ').trim(), 'Side by side 2 Terminal 1 Terminal 2 Single 1 Terminal 3');
	});

	await step('a terminal in the list opens with its group, and a press in a pane makes it the one typed in', async () => {
		await list.getByRole('button', { name: 'Terminal 1', exact: true }).click();
		await pane('Terminal 2').waitFor();
		equal(await drawer.locator('.terminal-pane').count(), 2);
		await pane('Terminal 2').locator('canvas').click();
		await list.getByRole('button', { name: 'Terminal 2', exact: true, pressed: true }).waitFor();
		await run('touch two-again');
		await made('two-again');
	});

	await step('hiding keeps the shells, and the keyboard goes to the message box and back', async () => {
		await run('MARK=kept');
		await page.keyboard.press(`${mod}+j`);
		await drawer.waitFor({ state: 'hidden' });
		await inMessageBox();
		await page.keyboard.press(`${mod}+j`);
		await drawer.waitFor();
		await run('touch "var-$MARK"');
		await made('var-kept');
	});

	await step('hidden and shown again at once, the terminal has the keyboard', async () => {
		// Kept in an object, so that the wait is in place before the first press without waiting for its end.
		const seen = await drawer.evaluateHandle((node) => {
			const changes = { count: 0 };
			new MutationObserver((records) => {
				changes.count += records.length;
			}).observe(node, { attributeFilter: ['hidden'] });
			return changes;
		});
		await page.keyboard.press(`${mod}+j`);
		await page.keyboard.press(`${mod}+j`);
		await page.waitForFunction((changes) => changes.count >= 2, seen);
		await run('touch at-once');
		await made('at-once');
	});

	await step('find counts, steps and closes without typing into the shell', async () => {
		await run('clear; for i in 1 2 3; do echo "pear $i"; done');
		await page.keyboard.press(process.platform === 'darwin' ? 'Meta+f' : 'Control+Shift+f');
		const search = drawer.getByRole('search', { name: 'Find in terminal' });
		await search.getByRole('searchbox').waitFor();
		await page.waitForFunction(() => (document.activeElement as HTMLInputElement | null)?.type === 'search');
		await page.keyboard.type('pear 2');
		await search.getByText(/^\d\/\d$/).waitFor();
		await page.keyboard.press('Shift+Enter');
		await page.keyboard.press('Escape');
		await search.waitFor({ state: 'detached' });
		await run('touch after-find');
		await made('after-find');
	});

	await step('picked lines go to the message, and the paste of a copy goes to the shell', async () => {
		const canvas = pane('Terminal 2').locator('canvas');
		// Late output would take the selection away again.
		await run('clear; echo pickme; touch printed');
		await made('printed');
		await page.waitForTimeout(500);
		await canvas.click({ button: 'right' });
		await page.getByRole('menuitem', { name: 'Select all' }).click();
		await canvas.click({ button: 'right' });
		await page.getByRole('menuitem', { name: 'Add to chat' }).click();
		await page.getByRole('list', { name: 'Lines from terminals' }).getByText(/^Terminal 2 line/).waitFor();
		await inMessageBox();
		await page.getByRole('button', { name: /^Remove Terminal 2/ }).click();
		await page.getByRole('list', { name: 'Lines from terminals' }).waitFor({ state: 'detached' });
		await page.evaluate(() => navigator.clipboard.writeText('touch pasted'));
		await canvas.click({ button: 'right' });
		await page.getByRole('menuitem', { name: 'Paste' }).click();
		await typing();
		await page.keyboard.press('Enter');
		await made('pasted');
	});

	await step('picked lines are sent with a message, which names them', async () => {
		const canvas = pane('Terminal 2').locator('canvas');
		await canvas.click({ button: 'right' });
		await page.getByRole('menuitem', { name: 'Select all' }).click();
		await canvas.click({ button: 'right' });
		await page.getByRole('menuitem', { name: 'Add to chat' }).click();
		await inMessageBox();
		await page.keyboard.type('Why?');
		await page.keyboard.press('Enter');
		await page.locator('[data-role="user-text"]', { hasText: /Terminal 2 line.*Why\?/s }).waitFor();
		await page.getByRole('list', { name: 'Lines from terminals' }).waitFor({ state: 'detached' });
		equal(await page.getByLabel('Message', { exact: true }).inputValue(), '');
		await canvas.click();
	});

	await step('dragging the top edge makes the drawer taller, and it stays so after a reload', async () => {
		const before = (await drawer.boundingBox())!;
		await page.mouse.move(before.x + 200, before.y + 2);
		await page.mouse.down();
		await page.mouse.move(before.x + 200, before.y - 98, { steps: 5 });
		await page.mouse.up();
		equal(Math.round((await drawer.boundingBox())!.height - before.height), 100);
		await page.reload();
		await drawer.waitFor({ timeout: START_TIMEOUT });
		equal(Math.round((await drawer.boundingBox())!.height - before.height), 100);
		await inMessageBox();
		await pane('Terminal 2').locator('canvas').click();
		await run('touch "still-$MARK"');
		await made('still-kept');
	});

	await step('closing asks first; Cancel keeps the shell and Confirm ends it', async () => {
		await page.keyboard.press(`${mod}+w`);
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await dialog.waitFor({ state: 'hidden' });
		await run('touch not-closed');
		await made('not-closed');
		await action('Close Terminal').click();
		await dialog.getByRole('button', { name: 'Confirm' }).click();
		await pane('Terminal 2').waitFor({ state: 'detached' });
		await pane('Terminal 1').waitFor();
	});

	await step('a shell that ends by itself leaves the drawer, and the last one closes it', async () => {
		await run('exit');
		await pane('Terminal 1').waitFor({ state: 'detached' });
		await pane('Terminal 3').waitFor();
		await run('exit');
		await drawer.waitFor({ state: 'hidden' });
	});

	await step('on a phone-sized screen the drawer opens under the message box', async () => {
		await page.setViewportSize({ width: 390, height: 844 });
		await toggle.click();
		await drawer.locator('canvas').waitFor();
		const [box, message] = [(await drawer.boundingBox())!, (await page.getByLabel('Message', { exact: true }).boundingBox())!];
		equal(box.width, 390);
		equal(message.y + message.height <= box.y, true);
		await run('touch from-phone');
		await made('from-phone');
	});

	await step('no page errors', async () => {
		if (errors.length > 0) throw new Error(errors.join('; '));
	});
} finally {
	await browser.close();
	await stack.stop();
}
console.log(`screenshots in ${values.out}`);
process.exitCode = failed === 0 ? 0 : 1;
