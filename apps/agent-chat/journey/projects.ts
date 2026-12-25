// Adding projects against T3 Code's own server: a clone, a folder, the same folder again, a new project; the message being written goes along.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { startStack, T3_CHECKOUT, STEP_TIMEOUT as START_TIMEOUT } from './stack.ts';

const { values } = parseArgs({
	options: {
		t3: { type: 'string', default: T3_CHECKOUT },
		out: { type: 'string', default: join(tmpdir(), 'agent-chat-projects') },
		size: { type: 'string', default: '1280x800' },
		keep: { type: 'boolean', default: false },
	},
});
mkdirSync(values.out, { recursive: true });
const [width = 1280, height = 800] = values.size.split('x').map(Number);
let failed = 0;
const stack = await startStack({ t3: values.t3, keep: values.keep });
const browser = await chromium.launch();

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
const folders = dirname(stack.project);
const source = join(folders, 'source.git');
git(stack.project, 'add', '-A');
git(stack.project, '-c', 'user.name=Journey', '-c', 'user.email=journey@example.com', 'commit', '-qm', 'first');
git(folders, 'clone', '-q', '--bare', stack.project, source);

try {
	const context = await browser.newContext({ viewport: { width, height } });
	context.setDefaultTimeout(20_000);
	const page = await context.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
	const step = async (name: string, run: () => Promise<void>) => {
		if (failed > 0) return;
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

	const message = page.getByLabel('Message', { exact: true });
	const picker = page.getByRole('button', { name: /^Project:/ });
	const field = page.getByRole('combobox', { name: 'Add project' });
	const addFrom = async (place: string, draft: string) => {
		await page.goto(`${stack.appOrigin}/new`);
		await picker.waitFor({ timeout: START_TIMEOUT });
		await message.fill(draft);
		await picker.click();
		const add = page.getByRole('option', { name: 'Add project' }).or(page.getByRole('menuitem', { name: 'Add project' }));
		await add.click();
		await field.waitFor();
		await page.getByRole('option').filter({ hasText: place }).click();
	};
	const isIn = async (project: string, draft: string) => {
		await page.waitForURL(/\/new\/./);
		await page.getByRole('button', { name: `Project: ${project}` }).waitFor();
		assert.equal(await message.inputValue(), draft);
		await field.waitFor({ state: 'hidden' });
	};
	const banner = page.locator('.clone-banner');

	await step('a repository is cloned, and its project is open while that runs', async () => {
		await addFrom('Git URL', 'Goes along with the clone');
		await field.fill(`file://${source}`);
		await page.keyboard.press('Enter');
		await page.getByText('Select where to clone').waitFor();
		await field.fill(join(folders, 'cloned'));
		await page.getByRole('button', { name: /Clone/ }).last().click();
		await isIn('cloned', 'Goes along with the clone');
		await banner.waitFor({ state: 'hidden' });
		assert.ok(existsSync(join(folders, 'cloned/README.md')));
	});

	await step('a repository that is not there says so, and can be tried again', async () => {
		await addFrom('Git URL', 'Not this one');
		await field.fill(`file://${join(folders, 'nowhere.git')}`);
		await page.keyboard.press('Enter');
		await page.getByText('Select where to clone').waitFor();
		await field.fill(join(folders, 'nowhere'));
		await page.getByRole('button', { name: /Clone/ }).last().click();
		await banner.getByRole('button', { name: 'Retry' }).waitFor();
		assert.equal(await message.inputValue(), 'Not this one');
	});

	await step('a folder of this computer becomes a project', async () => {
		mkdirSync(join(folders, 'plain'));
		await addFrom('Local folder', 'Goes along with the folder');
		await field.fill(join(folders, 'plain'));
		await page.getByRole('button', { name: /^Add/ }).last().click();
		await isIn('plain', 'Goes along with the folder');
	});

	await step('the same folder again opens the project there is', async () => {
		const before = page.url();
		await addFrom('Local folder', 'Once more');
		await field.fill(join(folders, 'plain'));
		await page.keyboard.press('Enter');
		await isIn('plain', 'Once more');
		assert.equal(page.url(), before);
	});

	await step('a new project gets a folder of its own', async () => {
		await addFrom('New project', 'Goes along with the new one');
		await field.fill('Made here');
		await page.keyboard.press('Enter');
		await isIn('Made here', 'Goes along with the new one');
	});

	await step('no page errors', async () => assert.deepEqual(errors, []));
} finally {
	await browser.close();
	await stack.stop();
}
console.log(`screenshots in ${values.out}`);
process.exitCode = failed === 0 ? 0 : 1;
