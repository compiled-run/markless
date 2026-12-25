// Git actions against T3 Code's own server, in a throwaway repository whose only remote is a bare folder beside it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Locator } from 'playwright';
import { startStack, T3_CHECKOUT, STEP_TIMEOUT as START_TIMEOUT } from './stack.ts';

const { values } = parseArgs({
	options: {
		t3: { type: 'string', default: T3_CHECKOUT },
		out: { type: 'string', default: join(tmpdir(), 'agent-chat-git') },
		keep: { type: 'boolean', default: false },
	},
});
mkdirSync(values.out, { recursive: true });
let failed = 0;
const stack = await startStack({ t3: values.t3, keep: values.keep, isRepository: false });
const browser = await chromium.launch();

const remote = join(dirname(stack.project), 'remote.git');
const gitIn = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const git = (...args: string[]) => gitIn(stack.project, ...args);
const write = (path: string, text: string) => writeFileSync(join(stack.project, path), text);
const hook = (name: string, script: string) => {
	const path = join(stack.project, '.git/hooks', name);
	writeFileSync(path, `#!/bin/sh\n${script}\n`);
	chmodSync(path, 0o755);
};

try {
	const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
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
	const { threadId } = await stack.seed('showcase', 'Git actions', 'Show me');
	await page.goto(`${stack.appOrigin}/thread/${encodeURIComponent(threadId)}`);

	const card = page.getByRole('complementary', { name: 'Thread details' });
	const quick = (name: string) => card.getByRole('group', { name: /^Git actions/ }).getByRole('button', { name, exact: true });
	const branch = (name: string) => card.getByRole('button', { name: `Branch: ${name}`, exact: true });
	const pickFromMenu = async (name: string) => {
		await card.getByRole('button', { name: 'Git action options' }).click();
		await page.getByRole('menuitem', { name, exact: true }).click();
	};
	const says = (text: string | RegExp) => card.getByRole('status').filter({ hasText: text }).waitFor();
	const commitDialog = page.getByRole('dialog', { name: 'Commit changes' });
	const message = commitDialog.getByLabel('Commit message (optional)');
	const problem = page.getByRole('region', { name: 'Messages' });
	const isFocused = (name: string) => page.waitForFunction((wanted) => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent) === wanted, name);
	// Opening the menu asks for the status again: git commands typed elsewhere announce nothing.
	const lookAgain = async () => {
		await card.getByRole('button', { name: 'Git action options' }).click();
		await page.getByRole('menuitem', { name: 'Commit', exact: true }).waitFor();
		await page.keyboard.press('Escape');
		await page.getByRole('menuitem', { name: 'Commit', exact: true }).waitFor({ state: 'hidden' });
	};
	const commitAs = async (text: string) => {
		await openCommit();
		await message.fill(text);
		await commitDialog.getByRole('button', { name: 'Commit', exact: true }).click();
	};
	const equal = (actual: string, expected: string) => {
		if (actual !== expected) throw new Error(`expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
	};
	// The card answers a pick before git has finished with it.
	const becomes = async (read: () => string, expected: string) => {
		const until = Date.now() + 10_000;
		while (read() !== expected && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 100));
		equal(read(), expected);
	};

	// The message box is ready once it has the focus; what is typed before that is cleared by the opening.
	const openCommit = async () => {
		await pickFromMenu('Commit');
		await page.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA');
	};

	await step('a folder without git is made a repository', async () => {
		await card.getByRole('button', { name: 'Initialize Git' }).click({ timeout: START_TIMEOUT });
		await quick('Commit').waitFor();
		equal(String(existsSync(join(stack.project, '.git'))), 'true');
		git('config', 'user.name', 'Journey');
		git('config', 'user.email', 'journey@example.com');
		git('checkout', '-qB', 'main');
		git('add', '-A');
		git('commit', '-qm', 'Start');
		write('README.md', '# demo project\n\nMore.\n');
		write('notes.md', 'one\n');
		await lookAgain();
	});

	await step('the card shows the branch, the changes and the one action the folder is ready for', async () => {
		await branch('main').waitFor({ timeout: START_TIMEOUT });
		await quick('Commit').waitFor();
		await card.getByRole('button', { name: 'Git action options' }).click();
		await page.getByRole('menuitem', { name: 'Publish repository...' }).waitFor();
		equal((await page.getByRole('menuitem').allInnerTexts()).join(), 'Commit,Publish repository...');
		await page.keyboard.press('Escape');
	});

	await step('publishing says what the server still needs', async () => {
		await pickFromMenu('Publish repository...');
		const publish = page.getByRole('dialog', { name: 'Publish repository' });
		await publish.getByText('Setup required.').first().waitFor();
		equal(String(await publish.getByRole('button', { name: 'Next' }).isDisabled()), 'true');
		await page.keyboard.press('Escape');
		await publish.waitFor({ state: 'hidden' });
	});

	await step('a commit takes the chosen files and the message', async () => {
		await openCommit();
		await commitDialog.getByRole('button', { name: 'Edit', exact: true }).click();
		await commitDialog.getByRole('checkbox', { name: 'Include notes.md' }).uncheck();
		await commitDialog.getByText('Excluded').waitFor();
		await commitDialog.getByRole('button', { name: 'Done', exact: true }).click();
		await commitDialog.getByText('(1 of 2)').waitFor();
		await message.fill('Say more');
		await commitDialog.getByRole('button', { name: 'Commit', exact: true }).click();
		await commitDialog.waitFor({ state: 'hidden' });
		await says('Say more');
		await becomes(() => git('log', '-1', '--format=%s', '--name-only'), 'Say more\n\nREADME.md');
		await becomes(() => git('status', '--porcelain'), '?? notes.md');
	});

	await step('Escape puts the commit dialog away with what was typed', async () => {
		await openCommit();
		await message.fill('Never mind');
		await page.keyboard.press('Escape');
		await commitDialog.waitFor({ state: 'hidden' });
		await isFocused('Git action options');
		await openCommit();
		equal(await message.inputValue(), '');
		await commitDialog.getByRole('button', { name: 'Include notes.md' }).waitFor({ state: 'detached' });
		await commitDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
	});

	await step('a commit on a new branch takes the thread along', async () => {
		await openCommit();
		await message.fill('Add the notes');
		await commitDialog.getByRole('button', { name: 'Commit on new branch' }).click();
		await branch('feature/add-the-notes').waitFor();
		await becomes(() => git('branch', '--show-current'), 'feature/add-the-notes');
		await becomes(() => git('log', '-1', '--format=%s'), 'Add the notes');
	});

	await step('the picker and the git menu open under their rows, as wide as these', async () => {
		const under = async (row: Locator, opened: Locator) => {
			const [above, below] = [await row.boundingBox(), await opened.boundingBox()];
			assert.ok(above && below);
			assert.deepEqual([below.x - above.x, below.width - above.width, below.y - above.y - above.height].map(Math.round), [0, 0, 4]);
		};
		await branch('feature/add-the-notes').click();
		await isFocused('Search refs');
		await under(branch('feature/add-the-notes'), page.getByRole('dialog', { name: 'Branches' }));
		await page.keyboard.press('Escape');
		await card.getByRole('button', { name: 'Git action options' }).click();
		await page.getByRole('menu', { name: 'Git action options' }).waitFor();
		await under(card.getByRole('group', { name: /^Git actions/ }), page.getByRole('menu', { name: 'Git action options' }));
		await page.keyboard.press('Escape');
	});

	await step('the picker changes to another branch, and makes one that does not exist', async () => {
		await branch('feature/add-the-notes').click();
		await isFocused('Search refs');
		await page.keyboard.type('main');
		await page.getByRole('option', { name: /^main/ }).click();
		await branch('main').waitFor();
		await becomes(() => git('branch', '--show-current'), 'main');
		await branch('main').click();
		await isFocused('Search refs');
		await page.keyboard.type('try  this');
		await page.getByRole('option', { name: 'Create new ref "try-this"' }).waitFor();
		await page.keyboard.press('Enter');
		await branch('try-this').waitFor();
		await becomes(() => git('branch', '--show-current'), 'try-this');
		await page.waitForFunction(() => document.activeElement?.getAttribute('name') === 'message');
	});

	await step('with a remote, a branch is pushed', async () => {
		gitIn(dirname(remote), 'init', '-q', '--bare', '-b', 'main', remote);
		git('remote', 'add', 'origin', remote);
		git('push', '-q', '-u', 'origin', 'main');
		git('remote', 'set-head', 'origin', 'main');
		write('try.md', 'try\n');
		await commitAs('Try this');
		await says('Try this');
		await pickFromMenu('Push');
		await says(/Pushed/);
		await becomes(() => gitIn(remote, 'log', '-1', '--format=%s', 'try-this'), 'Try this');
	});

	await step('the default branch is only pushed after asking', async () => {
		await branch('try-this').click();
		await page.getByRole('option', { name: /^main/ }).click();
		await branch('main').waitFor();
		write('README.md', '# demo project\n\nMost.\n');
		const question = page.getByRole('dialog', { name: 'Commit & push to default ref?' });
		await quick('Commit & push').click();
		await isFocused('Abort');
		await question.getByRole('button', { name: 'Abort' }).click();
		await question.waitFor({ state: 'hidden' });
		await becomes(() => git('status', '--porcelain'), 'M README.md');
		await commitAs('Say most');
		await says('Say most');
		await pickFromMenu('Push');
		const push = page.getByRole('dialog', { name: 'Push to default ref?' });
		await push.getByRole('button', { name: 'Push to main' }).click();
		await says(/Pushed/);
		await becomes(() => gitIn(remote, 'log', '-1', '--format=%s', 'main'), 'Say most');
	});

	await step('a branch behind its remote is pulled', async () => {
		const other = join(dirname(stack.project), 'other');
		gitIn(dirname(other), 'clone', '-q', remote, other);
		writeFileSync(join(other, 'theirs.md'), 'theirs\n');
		gitIn(other, 'add', '-A');
		gitIn(other, '-c', 'user.name=Other', '-c', 'user.email=other@example.com', 'commit', '-qm', 'From elsewhere');
		gitIn(other, 'push', '-q');
		git('fetch', '-q');
		await card.getByRole('button', { name: 'Git action options' }).click();
		await page.getByText('Behind upstream. Pull/rebase first.').waitFor();
		await page.keyboard.press('Escape');
		await quick('Pull').click();
		await says(/Pulled/);
		await becomes(() => git('log', '-1', '--format=%s'), 'From elsewhere');
	});

	await step('a hook shows its last line while it runs, and its refusal stays until dismissed', async () => {
		hook('pre-commit', 'echo "checking the words"; sleep 2; echo "too few words" >&2; exit 1');
		write('README.md', '# demo project\n');
		await commitAs('Say less');
		await says('checking the words');
		await problem.getByText('Action failed').waitFor();
		await becomes(() => git('log', '-1', '--format=%s'), 'From elsewhere');
		await problem.getByRole('button', { name: 'Dismiss' }).click();
		await problem.getByText('Action failed').waitFor({ state: 'detached' });
		await openCommit();
		equal(await message.inputValue(), 'Say less');
		await page.keyboard.press('Escape');
		rmSync(join(stack.project, '.git/hooks/pre-commit'));
	});

	await step('a push can be stopped', async () => {
		await commitAs('Say less');
		await says('Say less');
		hook('pre-push', 'echo "slow check" >&2; sleep 30');
		await pickFromMenu('Push');
		await page.getByRole('dialog', { name: 'Push to default ref?' }).getByRole('button', { name: 'Push to main' }).click();
		await card.getByRole('button', { name: 'Cancel', exact: true }).click();
		await quick('Push').waitFor();
		await becomes(() => gitIn(remote, 'log', '-1', '--format=%s', 'main'), 'From elsewhere');
		equal(String(await problem.getByText('Action failed').count()), '0');
		rmSync(join(stack.project, '.git/hooks/pre-push'));
	});

	await step('what cannot be done says why', async () => {
		git('checkout', '-q', '--detach');
		await card.getByRole('button', { name: 'Git action options' }).click();
		await page.getByText(/^Detached HEAD: create and check out a branch/).waitFor();
		await page.keyboard.press('Escape');
		await card.getByRole('button', { name: 'Branch: Select ref' }).waitFor();
		git('checkout', '-q', 'try-this');
		await lookAgain();
		await branch('try-this').waitFor();
	});

	await step('on a phone-sized screen the card lies over the chat, and Escape closes one layer at a time', async () => {
		await page.setViewportSize({ width: 390, height: 844 });
		const over = page.getByRole('dialog', { name: 'Thread details' });
		const toggle = page.getByRole('button', { name: 'Toggle thread details panel' }).filter({ visible: true });
		await toggle.click();
		await over.getByRole('button', { name: 'Git action options' }).click();
		await page.getByRole('menuitem', { name: 'Commit', exact: true }).waitFor();
		await page.keyboard.press('Escape');
		await page.getByRole('menuitem', { name: 'Commit', exact: true }).waitFor({ state: 'hidden' });
		equal(String(await over.isVisible()), 'true');
		await page.keyboard.press('Escape');
		await over.waitFor({ state: 'hidden' });
		await isFocused('Toggle thread details panel');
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
