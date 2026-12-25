// The Changes panel against T3 Code's own server: what a turn, the branch and a commit changed, and comments sent to the agent.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Locator } from 'playwright';
import { stoppedKeys } from './keys.ts';
import { startStack, T3_CHECKOUT, STEP_TIMEOUT as START_TIMEOUT } from './stack.ts';

const { values } = parseArgs({
	options: {
		t3: { type: 'string', default: T3_CHECKOUT },
		out: { type: 'string', default: join(tmpdir(), 'agent-chat-changes') },
		keep: { type: 'boolean', default: false },
	},
});
mkdirSync(values.out, { recursive: true });
let failed = 0;
const stack = await startStack({ t3: values.t3, keep: values.keep });
const browser = await chromium.launch();

const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Journey', '-c', 'user.email=journey@example.com', ...args], { cwd: stack.project });
const lines = (count: number, changed: Readonly<Record<number, string>> = {}) => Array.from({ length: count }, (_, i) => `export const item${i} = ${changed[i] ?? i};`).join('\n') + '\n';
mkdirSync(join(stack.project, 'src'), { recursive: true });
writeFileSync(join(stack.project, 'src/list.ts'), lines(60));
git('add', '-A');
git('commit', '-qm', 'Add the list');
git('checkout', '-qb', 'work');

try {
	const context = await browser.newContext({ viewport: { width: 1500, height: 900 } });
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

	const panel = page.getByRole('complementary', { name: 'Changes' }).or(page.getByRole('dialog', { name: 'Changes', exact: true }));
	const toggle = page.getByRole('button', { name: 'Toggle changes' });
	const scope = (title: string) => panel.getByRole('button', { name: `Diff scope: ${title}`, exact: true });
	const pickScope = async (from: string, ...names: string[]) => {
		await scope(from).click();
		// A turn's row also holds its time, and a commit's its age and short hash.
		for (const name of names) await page.getByRole('menu').getByText(name, { exact: true }).click();
		await page.getByRole('menu').first().waitFor({ state: 'hidden' });
	};
	const total = (added: number, removed: number) => panel.getByRole('group', { name: `${added} additions, ${removed} deletions` }).waitFor();
	const file = (path: string, isOpen: boolean) => panel.getByRole('button', { name: `${isOpen ? 'Collapse' : 'Expand'} ${path}`, exact: true });
	const line = (text: string) => panel.locator('[data-line]', { hasText: text }).first();

	await step('a turn shows the files it changed, with their counts', async () => {
		await page.getByRole('button', { name: /^Model: (?!Choose model)/ }).click();
		const search = page.getByRole('combobox', { name: 'Search models' });
		await search.fill('Question');
		await page.getByRole('option', { name: /^Question/ }).waitFor();
		await search.press('Enter');
		await page.keyboard.press('Escape');
		await search.waitFor({ state: 'hidden' });
		await page.getByLabel('Message', { exact: true }).fill('Change the list');
		await page.getByRole('button', { name: 'Send', exact: true }).click();
		// The dev server builds the thread page on this first visit.
		await page.waitForURL(/\/thread\//, { timeout: START_TIMEOUT });
		// The turn waits for its answer, so these changes are its own.
		await page.locator('[data-question]').waitFor();
		writeFileSync(join(stack.project, 'src/list.ts'), lines(60, { 5: '"five"', 40: '"forty"' }));
		writeFileSync(join(stack.project, 'src/list.test.ts'), "import { item1 } from './list.ts';\n\nif (item1 !== 1) throw new Error('wrong');\n");
		await page.getByLabel('Message', { exact: true }).press('Alt+1');
		await page.getByRole('button', { name: 'Send', exact: true }).waitFor();
		await toggle.click();
		await scope('Changes').waitFor();
		await total(5, 2);
		await pickScope('Changes', 'Latest turn');
		await scope('Latest turn').waitFor();
		await total(5, 2);
		await file('src/list.ts', false).waitFor();
		await panel.getByRole('button', { name: 'Expand all files' }).click();
		await file('src/list.ts', true).waitFor();
		await line('"five"').waitFor();
	});
	await step('a file folds and opens, and so do all of them', async () => {
		await file('src/list.ts', true).click();
		await file('src/list.ts', false).waitFor();
		await file('src/list.ts', false).click();
		await file('src/list.ts', true).waitFor();
		await panel.getByRole('button', { name: 'Collapse all files' }).click();
		await file('src/list.ts', false).waitFor();
		await file('src/list.test.ts', false).waitFor();
		await panel.getByRole('button', { name: 'Expand all files' }).click();
		await file('src/list.ts', true).waitFor();
	});
	await step('layout, wrapping, whitespace and test files switch', async () => {
		const switches = [
			['Split diff view', 'Split diff view', true],
			['Disable diff line wrapping', 'Enable diff line wrapping', false],
			['Show whitespace changes', 'Hide whitespace changes', false],
			['Hide test files', 'Hide test files', true],
		] as const;
		for (const [name, after, pressed] of switches) {
			await panel.getByRole('button', { name, exact: true }).click();
			await panel.getByRole('button', { name: after, exact: true, pressed }).waitFor();
		}
		await file('src/list.test.ts', true).waitFor({ state: 'detached' });
		await file('src/list.ts', true).waitFor();
		await page.screenshot({ path: join(values.out, 'split.png') });
		await panel.getByRole('button', { name: 'Stacked diff view' }).click();
		await panel.getByRole('button', { name: 'Hide test files' }).click();
		await file('src/list.test.ts', true).waitFor();
	});
	await step('the file tree folds its folders and goes to a file', async () => {
		await panel.getByRole('button', { name: 'Show file tree' }).click();
		const list = panel.getByRole('tree', { name: 'Latest turn files' });
		const folder = list.getByRole('treeitem', { name: 'src', exact: true });
		const row = list.getByRole('treeitem', { name: 'list.ts', exact: true });
		await row.waitFor();
		if ((await list.getByRole('treeitem').count()) !== 3) throw new Error('the tree does not hold one folder and two files');
		await folder.click();
		await row.waitFor({ state: 'detached' });
		if ((await folder.getAttribute('aria-expanded')) !== 'false') throw new Error('the closed folder says it is open');
		await panel.getByRole('button', { name: 'Expand all folders' }).click();
		await row.waitFor();
		await list.focus();
		if ((await stoppedKeys(page, ['ArrowDown', 'a', 'Tab'])) !== 'ArrowDown') throw new Error('the file list stops keys it does nothing with');
		for (const key of ['Home', 'ArrowRight', 'Enter']) await list.press(key);
		await list.getByRole('treeitem', { name: 'list.test.ts', exact: true, selected: true }).waitFor();
		await row.click();
		await list.getByRole('treeitem', { name: 'list.ts', exact: true, selected: true }).waitFor();
	});
	await step('the panel and the file tree are resized, and keep their width', async () => {
		const widthOf = async () => (await panel.boundingBox())!.width;
		const becomes = async (is: (width: number) => boolean, what: string) => {
			const until = Date.now() + 10_000;
			while (!is(await widthOf())) if (Date.now() > until) throw new Error(`${what}: the panel is ${await widthOf()} wide`);
		};
		const before = await widthOf();
		const edge = panel.getByRole('separator', { name: 'Resize changes', exact: true });
		const at = (await edge.boundingBox())!;
		await page.mouse.move(at.x + 1, 400);
		await page.mouse.down();
		for (let x = 0; x <= 100; x += 20) await page.mouse.move(at.x + 1 - x, 400);
		await page.mouse.up();
		await becomes((width) => Math.abs(width - before - 100) <= 1, `dragged 100 wider from ${before}`);
		await edge.focus();
		if ((await stoppedKeys(page, ['Tab'])) !== '') throw new Error('Tab does not leave the edge');
		await edge.press('Home');
		await becomes((width) => Math.abs(width - 360) <= 1, 'after Home');
		const files = panel.getByRole('separator', { name: 'Resize changed files' });
		const narrow = await files.getAttribute('aria-valuemax');
		await edge.press('End');
		await becomes((width) => width > before, 'after End');
		const widest = await widthOf();
		await page.waitForFunction((was) => document.querySelector('[aria-label="Resize changed files"]')?.getAttribute('aria-valuemax') !== was, narrow);
		const usual = await files.getAttribute('aria-valuenow');
		await files.press('ArrowLeft');
		await page.waitForFunction((is) => document.querySelector('[aria-label="Resize changed files"]')?.getAttribute('aria-valuenow') === is, String(Number(usual) + 16));
		const picked = await files.getAttribute('aria-valuenow');
		await page.reload();
		await file('src/list.ts', false).waitFor();
		if (Math.abs((await widthOf()) - widest) > 1) throw new Error(`the panel was ${widest} wide and is ${await widthOf()} after a reload`);
		if ((await files.getAttribute('aria-valuenow')) !== picked) throw new Error('the file tree forgot its width');
		await panel.getByRole('button', { name: 'Expand all files' }).click();
	});
	await step('a comment on lines waits in the message and is sent with it', async () => {
		await line('"five"').hover();
		await panel.locator('[data-utility-button]').first().click();
		const field = panel.getByRole('textbox', { name: /^Comment on lines/ });
		await field.fill('Spell this as a number');
		await panel.getByRole('button', { name: 'Comment', exact: true }).click();
		const waiting = page.getByRole('list', { name: 'Comments on changes' });
		await waiting.getByRole('listitem').waitFor();
		await panel.getByText('Spell this as a number').waitFor();
		await page.getByLabel('Message', { exact: true }).fill('Please fix');
		await page.getByRole('button', { name: 'Send', exact: true }).click();
		await waiting.waitFor({ state: 'detached' });
		await page.waitForFunction(() => document.querySelector<HTMLTextAreaElement>('textarea[name=message]')?.value === '');
		const sent = page.locator('[data-role="user-comment"]');
		await sent.getByText('Spell this as a number').waitFor();
		await sent.getByText('src/list.ts').first().waitFor();
		await page.locator('[data-role="user-text"] [data-md="p"]', { hasText: /^Please fix$/ }).waitFor();
		await page.locator('[data-question]').waitFor();
		await page.getByLabel('Message', { exact: true }).press('Alt+1');
		await page.getByRole('button', { name: 'Send', exact: true }).waitFor();
	});
	await step('an earlier turn, the uncommitted work and a commit can be picked', async () => {
		await pickScope('Latest turn', 'Turn', 'Turn 1');
		await scope('Turn 1').waitFor();
		await total(5, 2);
		await pickScope('Turn 1', 'Uncommitted');
		await scope('Uncommitted').waitFor();
		await total(5, 2);
		git('switch', '-qc', 'spell-items');
		git('add', '-A');
		git('commit', '-qm', 'Spell two items');
		await pickScope('Uncommitted', 'Commits', 'Spell two items');
		await scope('Spell two items').waitFor();
		await total(5, 2);
	});
	await step('the branch is compared with the base that is picked', async () => {
		await scope('Spell two items').click();
		await page.getByRole('menuitemradio', { name: 'Changes', exact: true }).click();
		await scope('Changes').waitFor();
		await panel.getByRole('button', { name: /^Change comparison target/ }).click();
		const search = page.getByRole('combobox', { name: 'Search refs' });
		await search.pressSequentially('ma');
		await page.getByRole('option').first().waitFor();
		await page.screenshot({ path: join(values.out, 'base-refs.png') });
		await search.press('Enter');
		await total(5, 2);
	});
	await step('unchanged lines open around a change', async () => {
		await file('src/list.ts', false).click();
		await line('"five"').waitFor();
		const before = await panel.locator('[data-line]').count();
		await panel.locator('[data-expand-button]').first().click();
		await page.waitForFunction((count) => {
			const root = document.querySelector('.diff-render-surface');
			let found = 0;
			for (const host of root?.querySelectorAll('*') ?? []) found += host.shadowRoot?.querySelectorAll('[data-line]').length ?? 0;
			return found > count;
		}, before);
	});
	await step('the panel closes and opens by key, and stays open after a reload', async () => {
		await page.keyboard.press('ControlOrMeta+d');
		await panel.waitFor({ state: 'detached' });
		await page.keyboard.press('ControlOrMeta+d');
		await panel.waitFor();
		await page.reload();
		await panel.waitFor();
		await scope('Changes').waitFor();
		await file('src/list.ts', false).waitFor();
	});
	await step('the keyboard keeps its place', async () => {
		const focused = async (target: Locator, what: string) =>
			page.waitForFunction((node) => {
				let active = document.activeElement;
				while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
				return active === node;
			}, await target.elementHandle()).catch(() => {
				throw new Error(`the focus is not on ${what}`);
			});
		const message = page.getByLabel('Message', { exact: true });
		await focused(message, 'the message box of the opened page');
		await page.keyboard.press('ControlOrMeta+d');
		await panel.waitFor({ state: 'detached' });
		await focused(message, 'the message box after closing the panel');
		await page.keyboard.press('ControlOrMeta+d');
		await panel.waitFor();
		await focused(scope('Changes'), 'the opened panel');
		await file('src/list.ts', false).click();
		await file('src/list.ts', true).waitFor();
		await focused(file('src/list.ts', true), 'the opened file');
		// This browser refuses the clipboard without asking, which is when the older way of copying is used.
		await panel.getByRole('button', { name: 'Copy file path' }).first().click();
		await panel.getByRole('button', { name: 'Copied' }).waitFor();
		await pickScope('Changes', 'Uncommitted');
		await focused(scope('Uncommitted'), 'the scope button after a pick');
		await pickScope('Uncommitted', 'Changes');
		const base = panel.getByRole('button', { name: /^Change comparison target/ });
		await base.click();
		await page.getByRole('option').first().click();
		await focused(base, 'the comparison button after a pick');
		await panel.getByRole('button', { name: 'Close changes' }).click();
		await panel.waitFor({ state: 'detached' });
		await focused(message, 'the message box after the close button');
	});
	await step('a press on a file counts when the changes are read again under it', async () => {
		if (!(await panel.isVisible())) await page.keyboard.press('ControlOrMeta+d');
		const button = file('src/list.ts', false);
		await button.waitFor();
		const box = (await button.boundingBox())!;
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await page.mouse.down();
		await panel.getByRole('button', { name: /^Refresh(ing)? diff$/ }).evaluate(async (node: HTMLElement) => {
			// Watched in the page: the reading can be over between two looks from outside.
			const isNamed = (name: string) =>
				new Promise<void>((done) => {
					const look = () => (node.getAttribute('aria-label') === name ? done() : requestAnimationFrame(look));
					look();
				});
			const isReading = new Promise<void>((done) => new MutationObserver((_, watch) => node.getAttribute('aria-label') === 'Refreshing diff' && (watch.disconnect(), done())).observe(node, { attributes: true }));
			node.click();
			await isReading;
			await isNamed('Refresh diff');
		});
		await page.mouse.up();
		await file('src/list.ts', true).waitFor();
		await page.keyboard.press('ControlOrMeta+d');
		await panel.waitFor({ state: 'detached' });
	});
	await step('on a phone-sized screen the panel is a dialog with its files as they were, and none of its controls lies over another', async () => {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.keyboard.press('ControlOrMeta+d');
		const dialog = page.getByRole('dialog', { name: 'Changes' });
		await dialog.waitFor();
		await file('src/list.ts', true).waitFor();
		await page.waitForFunction(() => document.querySelector('.diff-panel')?.getAnimations().length === 0);
		const covered = await dialog.evaluate((node) =>
			[...node.querySelectorAll<HTMLElement>('button')].flatMap((button) => {
				const box = button.getBoundingClientRect();
				if (box.width === 0 || button.closest('[role="menu"]')) return [];
				const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
				return top && button.contains(top) ? [] : [button.getAttribute('aria-label')];
			}),
		);
		if (covered.length > 0) throw new Error(`covered: ${covered.join(', ')}`);
		await page.screenshot({ path: join(values.out, 'narrow.png') });
		await panel.getByRole('button', { name: /^Change comparison target/ }).click();
		await page.getByRole('combobox', { name: 'Search refs' }).press('Escape');
		await page.getByRole('combobox', { name: 'Search refs' }).waitFor({ state: 'hidden' });
		await dialog.waitFor();
		const isReached = await page.locator('textarea[name="message"]').evaluate((node: HTMLElement) => {
			node.focus();
			return document.activeElement === node;
		});
		if (isReached) throw new Error('the page behind the dialog can still be reached');
		await page.keyboard.press('Escape');
		await dialog.waitFor({ state: 'detached' });
		await page.waitForFunction(() => document.activeElement?.getAttribute('name') === 'message');
	});
	await step('no error was thrown on the page', async () => {
		if (errors.length > 0) throw new Error(errors.join('; '));
	});
} finally {
	await browser.close();
	await stack.stop();
}
console.log(`screenshots in ${values.out}`);
process.exitCode = failed === 0 ? 0 : 1;
