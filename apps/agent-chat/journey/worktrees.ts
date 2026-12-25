// A first message sent into a worktree of its own, against T3 Code's own server and a throwaway repository.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { pickModel } from './model-picker.ts';
import { startStack, T3_CHECKOUT, STEP_TIMEOUT as START_TIMEOUT } from './stack.ts';

const { values } = parseArgs({
	options: {
		t3: { type: 'string', default: T3_CHECKOUT },
		out: { type: 'string', default: join(tmpdir(), 'agent-chat-worktrees') },
		size: { type: 'string', default: '1400x900' },
		keep: { type: 'boolean', default: false },
	},
});
mkdirSync(values.out, { recursive: true });
rmSync(join(values.out, 'setup-may-end'), { force: true });
let failed = 0;
const stack = await startStack({ t3: values.t3, keep: values.keep });
const browser = await chromium.launch();

const HOME = '/';
const git = (...args: string[]) => execFileSync('git', args, { cwd: stack.project, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const LAYOUT = 'git worktree add -q -b "$T3_WORKTREE_BRANCH" "$T3_WORKTREE_PROJECT_PATH"';
const project = (file: object) => writeFileSync(join(stack.project, 't3.json'), JSON.stringify(file));
const commit = (text: string) => {
	git('add', '-A');
	git('commit', '-qm', text);
};
git('config', 'user.name', 'Journey');
git('config', 'user.email', 'journey@example.com');
commit('first');

try {
	const [width = 1400, height = 900] = values.size.split('x').map(Number);
	const context = await browser.newContext({ viewport: { width, height } });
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

	const message = page.getByLabel('Message', { exact: true });
	const strip = page.locator('.composer-strip');
	const workspace = strip.getByRole('button', { name: /^Workspace/ });
	const setup = page.getByRole('region', { name: 'Worktree setup' });
	const stage = (name: string, status: string) => setup.locator(`[data-stage="${name}"][data-status="${status}"]`);
	const reply = page.getByText('This turn is a replay');
	const card = page.getByRole(width < 768 ? 'dialog' : 'complementary', { name: 'Thread details' });
	const approval = page.getByRole('alertdialog');
	const worktrees = () => git('worktree', 'list').split('\n').length;
	const openNew = async () => {
		await page.goto(`${stack.appOrigin}${HOME}`);
		await workspace.waitFor({ timeout: START_TIMEOUT });
	};
	const useWorktree = async () => {
		await workspace.click();
		await page.getByRole('menuitemradio', { name: 'New worktree' }).click();
		await strip.getByRole('button', { name: 'Workspace: New worktree' }).waitFor();
	};
	const send = async (text: string) => {
		await message.fill(text);
		await page.keyboard.press('Enter');
	};

	const sentTo = async () => {
		await page.waitForURL(/\/thread\//);
	};
	const released = join(values.out, 'setup-may-end');
	const chip = page.getByRole('button', { name: /^Background setup/ });

	await step('a message goes into a new worktree and the agent works there while the setup runs on', async () => {
		// The setup ends when the test says so, and this agent talks until it is stopped: no step depends on how fast the machine is.
		stack.setupScript(`echo first line; until [ -e '${released}' ]; do sleep 0.2; done; echo last line`);
		await openNew();
		await pickModel(page, 'Long stream');
		await useWorktree();
		await send('Work in a folder of your own');
		await sentTo();
		await page.locator('main').getByText('Work in a folder of your own').first().waitFor();
		await chip.click();
		await stage('setup-script', 'running').waitFor();
		await setup.getByText('first line', { exact: true }).waitFor();
		await setup.getByRole('button', { name: 'Details' }).click();
		await setup.getByText(/^t3\//).first().waitFor();
		await page.keyboard.press('Escape');
		await setup.waitFor({ state: 'hidden' });
	});

	await step('stopping the agent stops the setup', async () => {
		await page.getByRole('button', { name: 'Stop generation' }).click();
		await setup.getByText('Worktree setup cancelled').waitFor();
		assert.equal(worktrees(), 2);
		if (width < 768) await page.getByRole('button', { name: 'Toggle thread details panel' }).first().click();
		await card.getByRole('button', { name: /^Branch: t3\// }).waitFor();
		if (width < 768) await page.keyboard.press('Escape');
	});

	await step('the work done, the setup stays in the conversation until it ends too', async () => {
		await openNew();
		await pickModel(page, 'Showcase');
		await useWorktree();
		await send('Quick work, slow setup');
		await sentTo();
		await reply.waitFor();
		await stage('setup-script', 'running').waitFor();
		writeFileSync(released, '');
		await setup.waitFor({ state: 'hidden', timeout: 25_000 });
		assert.equal(worktrees(), 3);
	});

	await step('commands of the project are read and declined', async () => {
		stack.setupScript('');
		project({ worktreeLayout: { create: LAYOUT } });
		commit('a layout of its own');
		await openNew();
		await useWorktree();
		await send('Use the layout of the project');
		await approval.getByText(LAYOUT).waitFor();
		await approval.getByRole('button', { name: 'Cancel' }).click();
		await approval.waitFor({ state: 'hidden' });
		assert.equal(await message.inputValue(), 'Use the layout of the project');
		assert.equal(worktrees(), 3);
	});

	await step('approved commands make the folder', async () => {
		await page.getByRole('button', { name: 'Send' }).click();
		await approval.getByRole('button', { name: 'Approve and continue' }).click();
		await sentTo();
		await reply.waitFor();
		assert.equal(worktrees(), 4);
	});

	await step('a setup is cancelled, and tried again from its thread', async () => {
		project({ worktreeLayout: { create: `echo waiting; sleep 40; ${LAYOUT}` } });
		commit('a slow layout');
		await openNew();
		await useWorktree();
		await send('Never mind this one');
		await approval.getByRole('button', { name: 'Approve and continue' }).click();
		await sentTo();
		await setup.getByRole('button', { name: 'Cancel' }).click();
		await setup.getByText('Worktree setup cancelled').waitFor();
		assert.equal(worktrees(), 4);
		await page.getByRole('button', { name: 'Retry' }).click();
		await setup.getByRole('button', { name: 'Cancel' }).click();
		await setup.getByText('Worktree setup cancelled').waitFor();
	});

	await step('a setup that fails says why', async () => {
		project({ worktreeLayout: { create: 'echo no room left; exit 3' } });
		commit('a layout that fails');
		await openNew();
		await useWorktree();
		await send('This cannot work');
		await approval.getByRole('button', { name: 'Approve and continue' }).click();
		await sentTo();
		await page.getByText('Workspace preparation failed', { exact: true }).waitFor();
		await page.getByRole('button', { name: 'Retry' }).waitFor();
		const bar = page.getByRole('alert').filter({ hasText: 'layout command failed' });
		await bar.waitFor();
		await bar.getByRole('button', { name: 'Dismiss error' }).click();
		await bar.waitFor({ state: 'hidden' });
	});

	await step('no page errors', async () => assert.deepEqual(errors, []));
} finally {
	await browser.close();
	await stack.stop();
}
console.log(`screenshots in ${values.out}`);
process.exitCode = failed === 0 ? 0 : 1;
