// Pictures of a VS Code of its own with the packed .vsix installed, light and dark: node scripts/screenshots.ts <folder>
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
	downloadAndUnzipVSCode,
	resolveCliArgsFromVSCodeExecutablePath,
} from '@vscode/test-electron';
import { _electron } from 'playwright-core';
import manifest from '../package.json' with { type: 'json' };

// Without a network the page shows this .vsix, never the icon and publisher of the version in the store.
const nowhere = 'http://127.0.0.1:9';
const root = resolve(import.meta.dirname, '..');
const out = resolve(process.argv[2] ?? '.');
const executablePath = await downloadAndUnzipVSCode({
	version: 'stable',
	cachePath: join(root, '.vscode-test'),
});
const [cli, ...cliArgs] = resolveCliArgsFromVSCodeExecutablePath(executablePath);
for (const [name, theme] of [
	// First, because it draws the README's picture of the counter, which both pages show.
	['dark', 'Default Dark Modern'],
	['light', 'Default Light Modern'],
] as const) {
	const home = mkdtempSync(join(tmpdir(), 'tsui-'));
	try {
		const folders = ['--user-data-dir', join(home, 'u'), '--extensions-dir', join(home, 'x')];
		const vsix = join(root, `tsui-${manifest.version}.vsix`);
		const installed = spawnSync(cli!, [...cliArgs, ...folders, '--install-extension', vsix], {
			encoding: 'utf8',
		});
		if (installed.status) throw new Error(installed.stderr);
		mkdirSync(join(home, 'u/User'), { recursive: true });
		writeFileSync(
			join(home, 'u/User/settings.json'),
			JSON.stringify({
				'workbench.colorTheme': theme,
				'window.autoDetectColorScheme': false,
				'workbench.startupEditor': 'none',
				'workbench.secondarySideBar.defaultVisibility': 'hidden',
				'chat.disableAIFeatures': true,
				'chat.commandCenter.enabled': false,
				'editor.fontSize': 16,
				'editor.minimap.enabled': false,
				'editor.padding.top': 16,
				'editor.scrollbar.vertical': 'hidden',
				'editor.renderFinalNewline': 'off',
				'explorer.compactFolders': false,
				'telemetry.telemetryLevel': 'off',
				'update.mode': 'none',
				'git.enabled': false,
				'extensions.autoUpdate': false,
				'extensions.autoCheckUpdates': false,
				'http.proxy': nowhere,
			}),
		);
		const project = join(home, 'counter');
		cpSync(join(root, 'test/editor/project'), project, { recursive: true });
		const code = await _electron.launch({
			executablePath,
			args: [
				project,
				'--goto',
				`${join(project, 'pages/index.tsui')}:8`,
				...folders,
				'--disable-workspace-trust',
				'--skip-welcome',
				'--skip-release-notes',
				'--force-device-scale-factor=2',
				`--proxy-server=${nowhere}`,
			],
			env: Object.fromEntries(
				Object.entries(process.env).filter(([key]) => !/^(ELECTRON|VSCODE)_/.test(key)),
			) as Record<string, string>,
		});
		const page = await code.firstWindow();
		const session = await page.context().newCDPSession(page);
		await session.send('Emulation.setFocusEmulationEnabled', { enabled: true });
		// The README's pictures are on GitHub only once this folder is on main.
		await page.context().route('**/packages/vscode/images/*', (route) =>
			route.fulfill({
				path: join(
					root,
					'images',
					new URL(route.request().url()).pathname.split('/').at(-1)!,
				),
			}),
		);
		const size = (width: number, height: number) =>
			code.evaluate(
				({ BrowserWindow }, [w, h]) =>
					BrowserWindow.getAllWindows()[0]!.setContentSize(w!, h!),
				[width, height],
			);
		await size(1180, 460);
		await page.locator('.view-lines span.mtk1').first().waitFor({ timeout: 40_000 });
		await page.waitForTimeout(4000);
		// Opening at the last line scrolls the first one up a little.
		await page.mouse.move(900, 380);
		await page.mouse.wheel(0, -400);
		await page.waitForTimeout(500);
		await page.screenshot({ path: join(out, `window-${name}.png`) });
		if (name === 'dark') {
			// The seven lines alone: the cursor waits on the empty one after them.
			const clip = await page.evaluate(() => {
				const lines = [...document.querySelectorAll('.view-line')]
					.map((line) => ({
						box: line.getBoundingClientRect(),
						text: line.firstElementChild!.getBoundingClientRect(),
					}))
					.sort((a, b) => a.box.top - b.box.top)
					.slice(0, 7);
				const x = document
					.querySelector('.margin .line-numbers')!
					.getBoundingClientRect().left;
				const y = lines[0]!.box.top - 14;
				const right = Math.max(...lines.map(({ text }) => text.right)) + 28;
				return { x, y, width: right - x, height: lines[6]!.box.bottom + 14 - y };
			});
			await page.screenshot({
				path: join(root, 'images/counter-dark.png'),
				clip,
				style: '.cursors-layer, .view-overlays, .margin-view-overlays .current-line { visibility: hidden }',
			});
		}

		await size(1280, 1000);
		await page.keyboard.press('ControlOrMeta+Shift+X');
		const search = page.locator('.extensions-viewlet .suggest-input-container');
		await search.click();
		await page.keyboard.type('@installed tsui');
		await page.locator('.extension-list-item', { hasText: 'TSUI' }).first().click();
		await page.locator('.extension-editor').waitFor();
		// Off the list, so its hover card does not cover the page.
		await page.mouse.move(300, 700);
		await page.waitForTimeout(5000);
		await page.screenshot({ path: join(out, `page-${name}.png`) });
		await code.close();
	} finally {
		rmSync(home, { recursive: true, force: true });
	}
}
