import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { inkSheet, inkSymbol } from '../hosts/sprite.ts';
import { DASHBOARD } from './dashboard.ts';
import { FIRST_DEPLOY, FIRST_LINK } from './first-deploy.ts';
import { commandFor, MANAGERS } from './managers.ts';
import { MANAGER_MARKS } from './manager-marks.ts';
import { MARKS } from './marks.ts';
import { SIGN_UPS } from './sign-ups.ts';
import { TERMINALS } from './terminals.ts';

const lastRun = (host: string) => readFileSync(new URL(`../../../scripts/guides/${host}.txt`, import.meta.url), 'utf8');

it('inks the sign-up marks (run with -u after editing)', async () => {
	const symbols = Object.entries(MARKS).map(([id, d], at) => inkSymbol({ id, pieces: [{ d, fill: 'var(--history-tone)' }], seed: 91 + at * 7, fine: true }));
	await expect(inkSheet(symbols)).toMatchFileSnapshot('./marks.ink.svg');
});

it('inks the package manager logos (run with -u after editing)', async () => {
	const symbols = Object.entries(MANAGER_MARKS).map(([id, pieces], at) => inkSymbol({ id, pieces, seed: 131 + at * 7, fine: true, hatchOpacity: '.3' }));
	await expect(inkSheet(symbols)).toMatchFileSnapshot('./managers.ink.svg');
});

it.each(Object.entries(SIGN_UPS))('%s has only words the real sign-up page shows', (host, buttons) => {
	for (const { says } of buttons) expect(lastRun(`${host}-sign-up`)).toContain(says);
});

it("the dashboard has only words Cloudflare's shows", () => {
	for (const { says } of DASHBOARD) if (!says.startsWith('my-app')) expect(lastRun('cloudflare-dashboard')).toContain(says);
});

it.each(Object.entries(TERMINALS))('%s shows only what the last real run printed', (name, { lines }) => {
	const recorded = lastRun(name.split('-')[0]!);
	for (const { kind, text } of lines) expect(recorded, text).toContain(kind === 'type' ? text.replace('npx wrangler', 'wrangler').replace(/^\w+=\S+ /, '') : text);
});

it('plays the first deploy in the words wrangler has for it', () => {
	const recorded = lastRun('cloudflare-first-deploy');
	const said = FIRST_DEPLOY.flatMap(({ says, asks }) => (asks ? [...says, asks] : says)).concat(FIRST_LINK);
	for (const text of said) expect(recorded, text).toContain(text);
	expect(said.map((text) => recorded.indexOf(text))).toEqual(said.map((text) => recorded.indexOf(text)).toSorted((a, b) => a - b));
});

it('shows each package manager its own commands', () => {
	const source = readFileSync(new URL('./guide-terminal.tsui', import.meta.url), 'utf8');
	for (const { id } of MANAGERS) expect(source).toContain(`html[data-package-manager='${id}'] .variant[data-manager='${id}']`);
	expect(MANAGERS.map((manager) => commandFor(manager, 'npx wrangler deploy'))).toEqual(['npx wrangler deploy', 'pnpm dlx wrangler deploy', 'yarn dlx wrangler deploy', 'bunx wrangler deploy', 'nubx wrangler deploy', 'vlx wrangler deploy']);
	expect(commandFor(MANAGERS[5], 'npx wrangler deploy --temporary')).toBe('vlx -- wrangler deploy --temporary');
	expect(commandFor(MANAGERS[1], 'npm run build')).toBe('pnpm run build');
	expect(commandFor(MANAGERS[2], 'KEY=1 npm run dev')).toBe('KEY=1 yarn run dev');
	expect(MANAGERS.map((manager) => commandFor(manager, 'npm install postgres'))).toEqual(['npm install postgres', 'pnpm add postgres', 'yarn add postgres', 'bun add postgres', 'nub add postgres', 'vlt install postgres']);
});
