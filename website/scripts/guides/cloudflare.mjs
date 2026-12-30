// Follows the Cloudflare guide on a brand-new app with no account, and saves what the terminal really says. The sign-up page turns scripts away, so cloudflare-sign-up.txt is kept by hand.
// Run from website/: node scripts/guides/cloudflare.mjs [folder of packed @markless packages, to try them before a release]
import { chromium } from 'playwright-core';
import { STEPS } from '../../components/figures/guide/steps.ts';
import { newApp, visit } from './new-app.mjs';

const { run, write, change, addDeploy, locally, save, remove } = newApp('cloudflare', 'pages/router/deploying/cloudflare.mdx', process.argv[2]);
const browser = await chromium.launch();
try {
	change('vite.config.ts', (config) => config.replace('defineConfig({\n', `defineConfig({\n${STEPS['cloudflare-setup'].steps[0].code.match(/\tnitro: \{[\s\S]*?\n\t\},\n/)[0]}`));
	addDeploy();

	const tab = await browser.newPage();
	const address = run('npm run deploy -- --temporary').match(/https:\/\/my-app\.\S+workers\.dev/)[0];
	await visit(tab, address, 'Markless Router');
	// In its first seconds a new app's files are not on every machine yet, and the page reloads itself to fetch them.
	await tab.waitForTimeout(5000);
	await visit(tab, address, 'Markless Router');
	for (let press = 0; press < 3; press += 1) await tab.getByRole('button').click();
	await tab.getByText('Count 3').waitFor();

	change('pages/index.tsui', (home) => home.replace('Markless Router', 'My own app'));
	for (const { name, code } of STEPS['cloudflare-map'].steps) if (code) write(name, code.replace('your-key', 'abc123'));
	// The key is made up, so Google turns it down, and says so in one way for a made-up key and in another for none.
	const check = async (site) => {
		await visit(tab, `${site}/pizza`, 'Where is my pizza?');
		const said = await (await tab.goto(`${site}/api/map`)).text();
		if (!said.includes('API key is invalid')) throw new Error(`/api/map says: ${said}`);
	};
	await locally('npm run dev -- --port $PORT --strictPort', (local) => check(local.slice(0, -1)));
	run('npm run typecheck');

	run('npm run deploy -- --temporary');
	await visit(tab, address, 'My own app');
	run('npx wrangler secret put GOOGLE_KEY --name my-app --temporary', { input: 'abc123' });
	await tab.waitForTimeout(5000);
	await check(address);
	await visit(tab, `${address}/pizza`, 'Where is my pizza?');
	if ((await tab.content()).includes('abc123')) throw new Error('The page gave the key away.');
	save(address.match(/my-app\.([^.]+)\./)[1]);
} finally {
	await browser.close();
	remove();
}
