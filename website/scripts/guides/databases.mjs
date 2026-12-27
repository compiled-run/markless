// Follows the database page on a brand-new app: on Cloudflare with no account, then on this machine with a Postgres, and saves what the terminal really says.
// Run from website/: DATABASE_URL=<an empty Postgres> node scripts/guides/databases.mjs [folder of packed @markless packages]
import { chromium } from 'playwright-core';
import { newApp, visit } from './new-app.mjs';

const { run, write, change, block, addDeploy, locally, save, remove } = newApp('databases', 'pages/router/databases.mdx', process.argv[2]);
const browser = await chromium.launch();

/** You take a slice, and a friend with a browser of their own sees one fewer. */
async function share(address) {
	const [you, friend] = await Promise.all([0, 1].map(async () => (await browser.newContext()).newPage()));
	await visit(you, address, '6 slices left');
	await you.getByRole('button').click();
	await you.getByText('5 slices left').waitFor().catch(async () => {
		throw new Error(`After one slice, ${you.url()} says: ${await you.locator('body').innerText()}`);
	});
	await visit(friend, address, '5 slices left');
	for (let left = 4; left >= 0; left -= 1) {
		await friend.getByRole('button').click();
		await friend.getByText(`${left} slices left`).waitFor();
	}
	await friend.getByRole('button').click();
	await friend.waitForLoadState();
	await visit(you, address, '0 slices left');
}

try {
	const added = block('d1_databases').match(/\tnitro: \{[\s\S]*?\n\t\},\n/)[0];
	write('pages/index.tsui', block('function Home()'));
	write('api/slice.post.ts', block('function slice()'));
	change('vite.config.ts', (config) => config.replace('defineConfig({\n', `defineConfig({\n${added}`));
	write('pizza.ts', block("from 'cloudflare:workers'"));
	addDeploy();

	await locally('npm run dev -- --port $PORT --strictPort', share);
	const address = run('npm run deploy -- --temporary').match(/https:\/\/my-app\.\S+workers\.dev/)[0];
	// In its first seconds a new app is not on every machine yet, and a press can reach one without it.
	await visit(await browser.newPage(), address, '6 slices left');
	await new Promise((settled) => setTimeout(settled, 5000));
	await share(address);
	run('npm run deploy -- --temporary');
	await visit(await browser.newPage(), address, '0 slices left');
	run('npm run build');
	run('npx wrangler types -c .output/server/wrangler.json');

	if (process.env.DATABASE_URL) {
		change('vite.config.ts', (config) => config.replace(added, ''));
		run('npm install postgres');
		write('pizza.ts', block("from 'postgres'"));
		run('npm run build');
		await locally('node .output/server/index.mjs', share);
		run(`node --input-type=module -e "import postgres from 'postgres'; await postgres(process.env.DATABASE_URL).unsafe('DROP TABLE pizza'); process.exit()"`);
		await locally('npm run dev -- --port $PORT --strictPort', share);
	}
	save(address.match(/my-app\.([^.]+)\./)[1]);
} finally {
	await browser.close();
	remove();
}
